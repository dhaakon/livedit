import { Button, ButtonGroup } from '@dhaakon/ui';
import { LevelDot } from '../motion.jsx';
import { CloseIcon, EraserIcon, HighlighterIcon, PenIcon, PencilIcon, RedoIcon, UndoIcon, ClearIcon } from '../icons.jsx';
import { PALETTES, SIZES, SWATCH_NAMES } from './brush.js';

const TOOL_BUTTONS = [
  { value: 'pen', label: 'Pen', icon: <PenIcon />, key: 'P' },
  { value: 'highlighter', label: 'Highlighter', icon: <HighlighterIcon />, key: 'H' },
  { value: 'eraser', label: 'Eraser', icon: <EraserIcon />, key: 'E' },
];
const SIZE_NAMES = ['Small', 'Medium', 'Large'];

/**
 * The bar's row while drawing: tools on the left, sending on the right.
 * Stateless; App owns the brush and the surface does the drawing.
 */
export function DrawToolbar({ brush, ink, rec, level, saving, canRecord, onBrush, onUndo, onRedo, onClear, onRecord, onType, onSave, onClose }) {
  const kind = brush.tool === 'highlighter' ? 'highlighter' : 'pen';
  const palette = PALETTES[kind];
  const erasing = brush.tool === 'eraser';
  return (
    <div className="le-draw" role="group" aria-label="Draw on the page">
      <div className="le-draw__tools">
        <ButtonGroup className="le-tools" label="Tool">
          {TOOL_BUTTONS.map((t) => (
            <Button
              key={t.value}
              variant="outline"
              aria-pressed={brush.tool === t.value}
              aria-label={t.label}
              title={`${t.label} (${t.key})`}
              onClick={() => onBrush({ tool: t.value })}
              iconStart={t.icon}
            >
              <span className="le-label">{t.label}</span>
            </Button>
          ))}
        </ButtonGroup>
        <ButtonGroup className="le-swatches" label="Ink">
          {palette.map((c, i) => (
            <Button
              key={c.name}
              variant="outline"
              className="le-swatch"
              aria-pressed={!erasing && brush.color === i}
              aria-label={`${SWATCH_NAMES[kind][i]} ink`}
              title={SWATCH_NAMES[kind][i]}
              disabled={erasing}
              onClick={() => onBrush({ color: i })}
            >
              <span className={kind === 'pen' && i === 0 ? 'le-swatch__dot le-swatch__dot--auto' : 'le-swatch__dot'} style={{ background: c.value }} />
            </Button>
          ))}
        </ButtonGroup>
        <ButtonGroup className="le-sizes" label="Size">
          {SIZE_NAMES.map((name, i) => (
            <Button
              key={name}
              variant="outline"
              className="le-size"
              aria-pressed={brush.size === i}
              aria-label={`${name} ${erasing ? 'eraser' : 'line'}`}
              title={name}
              onClick={() => onBrush({ size: i })}
            >
              <span className="le-size__dot" style={{ width: 4 + i * 4, height: 4 + i * 4 }} data-px={SIZES[brush.tool][i]} />
            </Button>
          ))}
        </ButtonGroup>
      </div>
      <div className="le-draw__send">
        <ButtonGroup className="le-history-btns">
          <Button variant="ghost" className="le-icon-btn" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!ink.canUndo} onClick={onUndo}>
            <UndoIcon />
          </Button>
          <Button variant="ghost" className="le-icon-btn" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!ink.canRedo} onClick={onRedo}>
            <RedoIcon />
          </Button>
          <Button variant="ghost" className="le-icon-btn" aria-label="Clear the sketch" title="Clear" disabled={!ink.count} onClick={onClear}>
            <ClearIcon />
          </Button>
        </ButtonGroup>
        <Button
          variant={rec ? 'primary' : 'outline'}
          className={rec ? 'le-rec is-on' : 'le-rec'}
          onClick={onRecord}
          disabled={saving || !canRecord}
          title={canRecord ? 'Talk while you draw' : 'Recording needs the secure (https) link. You can type instead.'}
          iconStart={<LevelDot level={level} live={Boolean(rec)} />}
        >
          <span className="le-label-keep">{rec ? 'Stop' : 'Record'}</span>
        </Button>
        {!rec && (
          <Button variant="outline" className="le-icon-btn" aria-label="Type a note to go with the sketch" title="Type" disabled={saving} onClick={onType}>
            <PencilIcon />
          </Button>
        )}
        {!rec && (
          <Button variant="primary" onClick={onSave} disabled={saving || !ink.count} isPending={saving}>
            <span>Save<span className="le-label"> sketch</span></span>
          </Button>
        )}
        <Button variant="ghost" className="le-icon-btn" aria-label="Stop drawing" title="Stop drawing (Esc)" disabled={Boolean(rec) || saving} onClick={onClose}>
          <CloseIcon />
        </Button>
      </div>
    </div>
  );
}
