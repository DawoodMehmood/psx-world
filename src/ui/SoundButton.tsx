import { toggleSound } from '../sound/control';
import { useWorldStore } from '../store/useWorldStore';

const SPEAKER = 'M3 9v6h4l6 5V4L7 9z';
const WAVES = 'M15.5 8.5v7a4 4 0 0 0 0-7zM15.5 4.2v2.2a6 6 0 0 1 0 11.2v2.2a8 8 0 0 0 0-15.6z';
const CROSS = 'M15.2 9.6l1.4-1.4 2.2 2.2 2.2-2.2 1.4 1.4-2.2 2.2 2.2 2.2-1.4 1.4-2.2-2.2-2.2 2.2-1.4-1.4 2.2-2.2z';

/** The speaker in the top right corner: crossed out until sound is on. */
export function SoundButton() {
  const on = useWorldStore((s) => s.sound);
  return (
    <button className={`sound-button${on ? ' on' : ''}`} aria-label="Sound" aria-pressed={on} onClick={toggleSound} title={on ? 'Turn sound off (M)' : 'Turn sound on (M)'}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d={SPEAKER + (on ? WAVES : CROSS)} fill="currentColor" />
      </svg>
    </button>
  );
}
