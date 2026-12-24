/**
 * components/MindMap/LinkEdge.tsx
 *
 * A cross link between two branches (ADR-0020 E, mockup §05): an arc over
 * the row for neighbours, under it for distant pairs, with the relation as a
 * pill at the apex. Dashed while it is a proposal — the pill then carries
 * check and X; confirmed, a click on the pill asks "how are A and B related?"
 * as a side question. The geometry is read from the two nodes themselves
 * (positions and measured sizes), not from the handles: a tree edge leaves
 * the bottom and enters the top, an arc leaves and enters the same side.
 */

import { BaseEdge, EdgeLabelRenderer, useInternalNode, type EdgeProps } from '@xyflow/react';
import { Check, Link2, X } from 'lucide-react';
import { useStrings } from '../../strings';
import { linkGeometry, type Box } from './learning';

export interface LinkEdgeData {
  side: 'top' | 'bottom';
  lane?: number;
  label: string;
  state: 'confirmed' | 'proposed';
  dimmed?: boolean;
  onConfirm?: () => void;
  onReject?: () => void;
  onRemove?: () => void;
  onAsk?: () => void;
  [key: string]: unknown;
}

export function LinkEdge({ id, source, target, data }: EdgeProps) {
  const S = useStrings().learningMap;
  const a = useInternalNode(source);
  const b = useInternalNode(target);
  const link = data as LinkEdgeData | undefined;
  if (!a || !b || !link) return null;
  const box = (n: typeof a): Box => ({
    x: n.internals.positionAbsolute.x,
    y: n.internals.positionAbsolute.y,
    w: n.measured?.width ?? n.width ?? 220,
    h: n.measured?.height ?? n.height ?? 80,
  });
  const { path, labelX, labelY } = linkGeometry(box(a), box(b), link.side, link.lane ?? 0);
  const proposed = link.state === 'proposed';

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        className={`syflo-map-link-path${proposed ? ' proposed' : ''}`}
        style={link.dimmed ? { opacity: 0.35 } : undefined}
      />
      <EdgeLabelRenderer>
        <div
          className={`nodrag nopan syflo-map-xlabel${proposed ? ' proposed' : ''}`}
          data-testid={`mindmap-link-${link.state}`}
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
            zIndex: 4,
            ...(link.dimmed ? { opacity: 0.35 } : {}),
          }}
        >
          <Link2 size={11} className="shrink-0 opacity-70" />
          {proposed ? (
            <span>{link.label}</span>
          ) : (
            <button type="button" onClick={link.onAsk} className="hover:underline">{link.label}</button>
          )}
          {proposed ? (
            <>
              <button
                type="button"
                onClick={link.onConfirm}
                aria-label={S.linkConfirm}
                data-tip={S.linkConfirm}
                data-tip-below=""
                data-testid="mindmap-link-confirm"
                className="syflo-map-xbtn"
              >
                <Check size={11} />
              </button>
              <button
                type="button"
                onClick={link.onReject}
                aria-label={S.linkReject}
                data-tip={S.linkReject}
                data-tip-below=""
                data-testid="mindmap-link-reject"
                className="syflo-map-xbtn"
              >
                <X size={11} />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={link.onRemove}
              aria-label={S.linkRemove}
              data-tip={S.linkRemove}
              data-tip-below=""
              data-testid="mindmap-link-remove"
              className="syflo-map-xbtn opacity-50 hover:opacity-100"
            >
              <X size={11} />
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
