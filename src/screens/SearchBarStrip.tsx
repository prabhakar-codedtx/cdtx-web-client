import type { InputHTMLAttributes, Ref } from 'react';
import type { Atom, Block } from '@/lib/api/types';
import { stripFrameCss, textCss } from '@/lib/render/paint';
import { AtomView, type PartCtx } from '@/render/Parts';

const ALONG: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

/** The atom that is the box the viewer types in: no action, a text layer bound to `searchText`. */
const isInput = (a: Atom): boolean =>
  !a.action && (a.style?.layers ?? []).some((l) => l.type === 'text' && l.bind === 'searchText');

/**
 * The search bar as the CMS designs it (the Search Bar component, a strip): its Back, Search, Clear and
 * Voice buttons are drawn from their atoms and act through `onAction`; the atom whose text is bound to
 * `searchText` is the real input, in that text's own style. The screen keeps what is typed.
 */
export function SearchBarStrip({
  block,
  inputRef,
  inputProps,
  voice,
  onAction,
}: {
  block: Block;
  inputRef: Ref<HTMLInputElement>;
  inputProps: InputHTMLAttributes<HTMLInputElement>;
  /** The browser can listen: without it the Voice button is not drawn. */
  voice: boolean;
  onAction: (action: string) => void;
}) {
  const s = block.card.strip;
  const ctx: PartCtx = { title: null, fit: 1, cardW: 0, aspect: null, onAction: (a) => onAction(a) };
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: s?.direction === 'column' ? 'column' : 'row',
        alignItems: ALONG[s?.align ?? ''] ?? 'center',
        gap: s?.gap ?? undefined,
        padding: `${s?.paddingY ?? 0}px ${s?.paddingX ?? 0}px`,
        width: '100%',
        boxSizing: 'border-box',
        ...stripFrameCss(block.card),
      }}
    >
      {block.atoms.map((a) => {
        // The mic is for an empty box: once there is text, only the clear (x) is offered.
        if (a.action === 'voice' && (!voice || String(inputProps.value ?? '') !== '')) return null;
        // The clear (x) button is there only while the box has text.
        if (a.action === 'clear' && String(inputProps.value ?? '') === '') return null;
        if (!isInput(a)) return <AtomView key={a.id} atom={a} ctx={ctx} inFrame={false} />;
        const layer = a.style.layers.find((l) => l.type === 'text');
        return (
          <input
            key={a.id}
            ref={inputRef}
            {...inputProps}
            style={{
              ...textCss(layer?.text, 1),
              flex: 1,
              minWidth: 0,
              background: 'transparent',
              border: 0,
              outline: 'none',
              padding: 0,
            }}
          />
        );
      })}
    </div>
  );
}
