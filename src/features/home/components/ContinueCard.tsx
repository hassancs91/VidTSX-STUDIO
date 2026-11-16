import { Bot, Wand2 } from 'lucide-react';
import { ProjectPoster, type PosterPalette } from '@shared/components/ProjectPoster';
import type { HomeContinueItem } from '../types';
import { formatRelative } from '../services/home-format';

interface Props {
  item: HomeContinueItem;
  /** Studio only: the poster data URL, or null for the placeholder. */
  posterSrc: string | null;
  palette: PosterPalette | null;
  onOpen: () => void;
}

type Kind = HomeContinueItem['kind'];

/** The kind chip on the picture: the same word the meta line starts with. */
const KIND_LABEL: Record<Kind, string> = { studio: 'Studio', motion: 'TSX', session: 'Agent' };
const KIND_DOT: Record<Kind, string> = {
  studio: 'bg-accent-green',
  motion: 'bg-accent-lilac',
  session: 'bg-accent',
};

/** A landscape project at least this wide (16:10 and up) fills the top of its
 *  card; a squarer or portrait one keeps its own shape in a box, as before.
 *  `Infinity` puts every poster back in its box. */
const POSTER_FILLS_FROM_ASPECT = 1.6;

/** Stretches the shared poster over the whole media area. Its box is sized by
 *  inline styles, so these must be the important variants. */
const POSTER_FILL = 'w-full! h-full! max-w-none! rounded-none! border-0!';

/** The icon tile for the kinds that have no poster of their own. */
function KindTile({ icon }: { icon: React.ReactNode }) {
  return (
    <div
      className="w-[46px] h-[46px] rounded-[12px] flex items-center justify-center text-text-muted"
      style={{ border: '0.5px solid var(--color-border-input)' }}
      data-poster="kind"
    >
      {icon}
    </div>
  );
}

function subtitle(item: HomeContinueItem): string {
  const when = formatRelative(item.updatedAtMs);
  switch (item.kind) {
    case 'studio':
      return ['Studio', `${item.width}×${item.height}`, when].filter(Boolean).join(' · ');
    case 'motion':
      return ['TSX', `v${item.versionCount}`, when].filter(Boolean).join(' · ');
    case 'session':
      return ['Agent', item.agentName, when].filter(Boolean).join(' · ');
  }
}

/** One Continue card — picture on top (a Studio poster, or the kind's icon),
 *  the kind chip on the picture, then name + meta; the same for all three
 *  kinds. */
export function ContinueCard({ item, posterSrc, palette, onOpen }: Props) {
  const fills =
    item.kind === 'studio' && item.height > 0 && item.width / item.height >= POSTER_FILLS_FROM_ASPECT;
  return (
    <button
      onClick={onOpen}
      data-home-card={item.kind}
      data-home-card-key={item.key}
      className="group text-left flex flex-col rounded-[12px] bg-app-surface border-[0.5px] border-border hover:bg-app-raise hover:border-border-hover transition-colors cursor-pointer overflow-hidden"
    >
      <div
        className={`relative w-full h-[110px] flex items-center justify-center ${fills ? '' : 'px-2'} ${
          item.kind === 'studio' ? 'bg-app-deep' : 'bg-app-raise'
        }`}
      >
        {item.kind === 'studio' && (
          <ProjectPoster
            src={posterSrc}
            width={item.width}
            height={item.height}
            name={item.title}
            palette={palette}
            className={fills ? POSTER_FILL : ''}
          />
        )}
        {item.kind === 'motion' && <KindTile icon={<Wand2 size={21} strokeWidth={1.5} />} />}
        {item.kind === 'session' && <KindTile icon={<Bot size={21} strokeWidth={1.5} />} />}
        <span className="absolute left-[7px] top-[7px] flex items-center gap-[5px] px-1.5 py-0.5 rounded-[5px] bg-app-deep/[0.72] font-mono text-[9px] leading-[1.35] uppercase tracking-[0.08em] text-text-secondary">
          <span className={`block w-[5px] h-[5px] rounded-full ${KIND_DOT[item.kind]}`} />
          {KIND_LABEL[item.kind]}
        </span>
      </div>
      <div className="px-2.5 pt-2 pb-[9px] w-full">
        <div className="text-[12px] font-semibold text-text-primary truncate">{item.title}</div>
        <div className="text-[10px] text-text-muted mt-0.5 truncate">{subtitle(item)}</div>
      </div>
    </button>
  );
}
