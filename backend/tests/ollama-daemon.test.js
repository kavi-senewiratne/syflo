/**
 * tests/ollama-daemon.test.js
 *
 * Syflo starts Ollama itself when a local model is chosen (ADR-0014). Nothing
 * here touches the machine: the port, the file system and the process table
 * are fakes handed in.
 */

const { EventEmitter } = require('events');
const path = require('path');
const { findOllamaBinary, createOllamaDaemon } = require('../ollama-daemon');

const existsAmong = (paths) => (p) => paths.includes(p);

describe('findOllamaBinary', () => {
  it('prefers the PATH over the known places', () => {
    const found = findOllamaBinary({
      platform: 'linux',
      env: { PATH: '/opt/tools/bin:/usr/bin' },
      homedir: '/home/kavi',
      exists: existsAmong(['/opt/tools/bin/ollama', '/usr/local/bin/ollama']),
    });
    expect(found).toBe('/opt/tools/bin/ollama');
  });

  it('finds a user-level Linux install that is not on the PATH (the 2026-11-10 case)', () => {
    const found = findOllamaBinary({
      platform: 'linux',
      env: { PATH: '/usr/bin:/bin' },
      homedir: '/home/kavi',
      exists: existsAmong(['/home/kavi/.local/ollama/bin/ollama']),
    });
    expect(found).toBe('/home/kavi/.local/ollama/bin/ollama');
  });

  it('knows the macOS app bundle and Homebrew', () => {
    const found = findOllamaBinary({
      platform: 'darwin',
      env: { PATH: '/usr/bin' },
      homedir: '/Users/kavi',
      exists: existsAmong(['/Applications/Ollama.app/Contents/Resources/ollama']),
    });
    expect(found).toBe('/Applications/Ollama.app/Contents/Resources/ollama');
  });

  it('knows the Windows per-user installer location and splits PATH on ;', () => {
    const local = 'C:\\Users\\kavi\\AppData\\Local';
    const found = findOllamaBinary({
      platform: 'win32',
      env: { Path: 'C:\\Windows;C:\\Windows\\System32', LOCALAPPDATA: local },
      homedir: 'C:\\Users\\kavi',
      exists: existsAmong([path.join(local, 'Programs', 'Ollama', 'ollama.exe')]),
    });
    expect(found).toBe(path.join(local, 'Programs', 'Ollama', 'ollama.exe'));
  });

  it('returns null when Ollama is installed nowhere', () => {
    const found = findOllamaBinary({ platform: 'linux', env: { PATH: '/usr/bin' }, homedir: '/home/x', exists: () => false });
    expect(found).toBeNull();
  });
});

// A fake daemon process: `answersAfter` fetches, then the port is "up".
function fakeWorld({ upAtStart = false, answersAfter = 2, binary = '/usr/local/bin/ollama' } = {}) {
  let probes = 0;
  let child = null;
  const spawned = [];
  const fetch = async () => {
    probes += 1;
    const up = upAtStart || (child !== null && probes > answersAfter);
    if (!up) throw new Error('ECONNREFUSED');
    return { ok: true };
  };
  const spawn = (cmd, args, opts) => {
    child = Object.assign(new EventEmitter(), { killed: false, kill: jest.fn(function () { this.killed = true; }) });
    spawned.push({ cmd, args, opts, child });
    return child;
  };
  const log = jest.fn();
  const daemon = createOllamaDaemon({
    fetch,
    spawn,
    findBinary: () => binary,
    env: { HOME: '/home/kavi' },
    log,
    waitMs: 2000,
    intervalMs: 1,
    sleep: () => Promise.resolve(),
  });
  // ensure() probes the port before it spawns, so a test that wants the
  // child has to let that first probe settle.
  const untilSpawned = async () => {
    for (let i = 0; i < 20 && spawned.length === 0; i += 1) await Promise.resolve();
    return spawned[0];
  };
  return { daemon, spawned, log, probes: () => probes, untilSpawned };
}

describe('createOllamaDaemon', () => {
  it('leaves a running daemon alone and never spawns', async () => {
    const w = fakeWorld({ upAtStart: true });
    await expect(w.daemon.ensure()).resolves.toBe('running');
    expect(w.spawned).toHaveLength(0);
    expect(w.daemon.startedByUs()).toBe(false);
    w.daemon.stop(); // nothing to kill, must not throw
  });

  it('spawns `ollama serve` when the port is dead and waits for it to answer', async () => {
    const w = fakeWorld();
    await expect(w.daemon.ensure()).resolves.toBe('started');
    expect(w.spawned).toHaveLength(1);
    expect(w.spawned[0].cmd).toBe('/usr/local/bin/ollama');
    expect(w.spawned[0].args).toEqual(['serve']);
    expect(w.daemon.startedByUs()).toBe(true);
    expect(w.log).toHaveBeenCalledWith(expect.stringContaining('Started Ollama'));
  });

  it('keeps the model loaded for the session but lets the user env win', async () => {
    const w = fakeWorld();
    const started = w.daemon.ensure();
    const { env } = (await w.untilSpawned()).opts;
    await started;
    expect(env.OLLAMA_KEEP_ALIVE).toBe('-1');
    expect(env.OLLAMA_FLASH_ATTENTION).toBe('1');
    expect(env.HOME).toBe('/home/kavi');

    let customEnv = null;
    const custom = createOllamaDaemon({
      fetch: async () => { throw new Error('down'); },
      spawn: (c, a, o) => { customEnv = o.env; return Object.assign(new EventEmitter(), { kill() {} }); },
      findBinary: () => '/x/ollama',
      env: { OLLAMA_KEEP_ALIVE: '5m' },
      waitMs: 0,
    });
    await custom.ensure();
    expect(customEnv.OLLAMA_KEEP_ALIVE).toBe('5m');
  });

  it('stops only the daemon it started', async () => {
    const w = fakeWorld();
    await w.daemon.ensure();
    const child = w.spawned[0].child;
    w.daemon.stop();
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(w.daemon.startedByUs()).toBe(false);
  });

  it('reports not-installed and spawns nothing when no binary exists', async () => {
    const w = fakeWorld({ binary: null });
    await expect(w.daemon.ensure()).resolves.toBe('not-installed');
    expect(w.spawned).toHaveLength(0);
    expect(w.log).toHaveBeenCalledWith(expect.stringContaining('not installed'));
  });

  it('reports failed when the spawned daemon dies right away', async () => {
    const w = fakeWorld({ answersAfter: 1000 });
    const p = w.daemon.ensure();
    (await w.untilSpawned()).child.emit('exit', 1);
    await expect(p).resolves.toBe('failed');
    expect(w.daemon.startedByUs()).toBe(false);
  });

  it('gives up on a binary that cannot run: error without exit, no wait, nothing to stop', async () => {
    const w = fakeWorld({ answersAfter: 1000 });
    const p = w.daemon.ensure();
    (await w.untilSpawned()).child.emit('error', new Error('spawn EACCES'));
    await expect(p).resolves.toBe('failed');
    expect(w.daemon.startedByUs()).toBe(false);
    expect(w.log).toHaveBeenCalledWith(expect.stringContaining('EACCES'));
    expect(w.probes()).toBeLessThan(5); // the wait loop ended with the error, not the deadline
  });

  it('stops a daemon that came up but never answered, instead of leaving it on the GPU', async () => {
    const w = fakeWorld({ answersAfter: 1e9 });
    await expect(w.daemon.ensure()).resolves.toBe('failed');
    expect(w.spawned[0].child.kill).toHaveBeenCalledTimes(1);
    expect(w.daemon.startedByUs()).toBe(false);
  });

  it('never rejects — a throwing dependency becomes a logged "failed"', async () => {
    const log = jest.fn();
    const daemon = createOllamaDaemon({
      fetch: async () => { throw new Error('down'); },
      spawn: () => { throw new Error('spawn exploded'); },
      findBinary: () => '/x/ollama',
      log,
    });
    await expect(daemon.ensure()).resolves.toBe('failed');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('spawn exploded'));
    expect(daemon.startedByUs()).toBe(false);
  });

  it('on Windows ends the whole process tree, because the model runner is a child of the daemon', async () => {
    const spawnSync = jest.fn();
    let child;
    const daemon = createOllamaDaemon({
      fetch: (() => { let n = 0; return async () => { n += 1; if (n < 3) throw new Error('down'); return { ok: true }; }; })(),
      spawn: () => { child = Object.assign(new EventEmitter(), { pid: 4242, killed: false, kill: jest.fn() }); return child; },
      spawnSync,
      platform: 'win32',
      findBinary: () => 'C:\\Users\\k\\AppData\\Local\\Programs\\Ollama\\ollama.exe',
      intervalMs: 1,
      sleep: () => Promise.resolve(),
    });
    await expect(daemon.ensure()).resolves.toBe('started');
    daemon.stop();
    expect(child.kill).not.toHaveBeenCalled();
    expect(spawnSync).toHaveBeenCalledWith('taskkill', ['/pid', '4242', '/T', '/F'], expect.any(Object));
  });

  it('shares one attempt between concurrent ensure() calls', async () => {
    const w = fakeWorld();
    const [a, b] = await Promise.all([w.daemon.ensure(), w.daemon.ensure()]);
    expect(a).toBe('started');
    expect(b).toBe('started');
    expect(w.spawned).toHaveLength(1);
  });
});
