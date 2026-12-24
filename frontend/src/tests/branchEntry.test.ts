import { describe, it, expect, beforeEach } from 'vitest';
import {
  findChildByPassage, normalizePassage, loadBranchEntries, saveBranchEntries,
} from '../chat/branchEntry';
import type { Chat } from '../types';

const child = (id: string, parent_word: string, parent_word_display?: string): Chat => ({
  id, title: id, parent_id: 'root', parent_word, parent_word_display, created_at: '2026-11-22T00:00:00.000Z',
});

describe('normalizePassage', () => {
  it('ignores case, whitespace runs, quotes and a trailing abbreviation', () => {
    expect(normalizePassage('Control Barrier Functions (CBF)')).toBe('control barrier functions');
    expect(normalizePassage('  "control  barrier functions". ')).toBe('control barrier functions');
    expect(normalizePassage('model predictive control (MPC)')).toBe('model predictive control');
  });
  it('keeps a parenthesis in the middle of a passage', () => {
    expect(normalizePassage('the set Ω (safe) of states')).toBe('the set ω (safe) of states');
  });
});

describe('findChildByPassage', () => {
  const children = [child('cbf', 'control barrier functions'), child('mpc', 'model predictive control', '$MPC$')];
  it('finds the branch born from the same passage, however it was written', () => {
    expect(findChildByPassage(children, 'Control Barrier Functions (CBF)')?.id).toBe('cbf');
    expect(findChildByPassage(children, '$MPC$')?.id).toBe('mpc');
  });
  it('finds nothing for a different passage or without children', () => {
    expect(findChildByPassage(children, 'reachability analysis')).toBeNull();
    expect(findChildByPassage(undefined, 'control barrier functions')).toBeNull();
    expect(findChildByPassage(children, '   ')).toBeNull();
  });
});

describe('branch entries', () => {
  beforeEach(() => localStorage.clear());
  it('survive a reload and tolerate garbage', () => {
    const m = new Map([['cbf', { kind: 'chat' as const, highlightId: 'mh1' }]]);
    saveBranchEntries(m);
    expect(loadBranchEntries().get('cbf')).toEqual({ kind: 'chat', highlightId: 'mh1' });
    localStorage.setItem('syflo.branchEntry', '{not json');
    expect(loadBranchEntries().size).toBe(0);
  });
});
