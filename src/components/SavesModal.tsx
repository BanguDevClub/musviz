import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import type { ExportSettings } from '../export/codecs.ts';
import {
  buildSaveExportFileName,
  downloadJsonFile,
  parseImportedSavedConfigs,
  serializeSavedConfigsToJson,
  type SavedConfiguration,
} from '../storage/saves.ts';
import { THEMES, type ThemeId } from '../themes/themes.ts';
import type { VisualizerConfig } from '../visualizer/types.ts';
import { BookmarkIcon } from './Icons.tsx';

interface SavesModalProps {
  open: boolean;
  saves: SavedConfiguration[];
  activeSaveId: string | null;
  currentThemeId: ThemeId;
  currentConfig: VisualizerConfig;
  currentExportSettings: ExportSettings;
  onClose: () => void;
  onSaveNew: (name: string) => boolean;
  onLoadSave: (save: SavedConfiguration) => void;
  onUpdateSave: (id: string) => boolean;
  onRenameSave: (id: string, name: string) => boolean;
  onDeleteSave: (id: string) => void;
  onImportSaves: (imported: SavedConfiguration[]) => boolean;
}

function formatSavedTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SavesModal({
  open,
  saves,
  activeSaveId,
  currentThemeId,
  currentConfig,
  currentExportSettings,
  onClose,
  onSaveNew,
  onLoadSave,
  onUpdateSave,
  onRenameSave,
  onDeleteSave,
  onImportSaves,
}: SavesModalProps) {
  const [nameInput, setNameInput] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [status, setStatus] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  const handleSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) {
      setStatus({ kind: 'warn', text: 'Enter a name for this configuration before saving.' });
      return;
    }
    const persisted = onSaveNew(cleaned);
    setNameInput('');
    setStatus(
      persisted
        ? { kind: 'ok', text: `Saved “${cleaned}” to browser storage.` }
        : {
            kind: 'warn',
            text: `Applied in session, but browser localStorage quota could not store “${cleaned}”.`,
          },
    );
  };

  const handleImportFile = async (file: File) => {
    const rawJson = await file.text();
    const parsed = parseImportedSavedConfigs(rawJson, file.name);
    if (parsed.warnings.length > 0 || parsed.saves.length === 0) {
      setStatus({ kind: 'warn', text: parsed.warnings[0] ?? 'No valid saves imported.' });
      return;
    }
    const persisted = onImportSaves(parsed.saves);
    setStatus(
      persisted
        ? {
            kind: 'ok',
            text: `Imported ${parsed.saves.length} configuration${parsed.saves.length === 1 ? '' : 's'} into browser storage.`,
          }
        : {
            kind: 'warn',
            text: `Imported ${parsed.saves.length} configuration(s), but localStorage could not persist changes.`,
          },
    );
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleImportFile(file);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="saves-modal-title"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div className="modal-header">
          <h2 id="saves-modal-title" className="modal-title">
            <BookmarkIcon size={18} />
            <span>Saved Configurations</span>
            <span className="brand-badge">{saves.length} saved</span>
          </h2>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="modal-body">
          <form className="section-block" onSubmit={handleSaveSubmit}>
            <div className="section-title">
              <span>Save Current Studio Setup</span>
              <span className="field-value">
                {currentConfig.profile} • {currentExportSettings.resolution} •{' '}
                {THEMES[currentThemeId].shortName}
              </span>
            </div>

            <div className="save-form-row">
              <input
                type="text"
                aria-label="Configuration Name"
                className="text-input"
                placeholder={
                  currentConfig.title.trim()
                    ? `e.g. ${currentConfig.title.trim()} Preset`
                    : 'Enter preset name'
                }
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Save to Browser
              </button>
            </div>
          </form>

          <div className="section-block">
            <div className="section-title">
              <span>Saved Presets ({saves.length})</span>
              <div className="chip-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => importInputRef.current?.click()}
                >
                  Import JSON
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={saves.length === 0}
                  onClick={() => {
                    downloadJsonFile(buildSaveExportFileName(), serializeSavedConfigsToJson(saves));
                    setStatus({
                      kind: 'ok',
                      text: `Exported ${saves.length} configuration${saves.length === 1 ? '' : 's'} to JSON.`,
                    });
                  }}
                >
                  Export All JSON
                </button>
              </div>
            </div>

            <input
              ref={importInputRef}
              type="file"
              aria-label="Import Saves JSON"
              className="sr-only"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleImportFile(file);
                }
                e.target.value = '';
              }}
            />

            {status && <div className={`status-box ${status.kind}`}>{status.text}</div>}

            {saves.length === 0 ? (
              <div className="status-box">
                <span>
                  No configurations saved yet. Name and save your current setup above, or import a
                  exported <code>.json</code> preset file.
                </span>
              </div>
            ) : (
              <div className="credit-list">
                {saves.map((save) => {
                  const isActive = save.id === activeSaveId;
                  const palette = save.config.syncPaletteWithTheme
                    ? THEMES[save.themeId].vizPalette
                    : save.config.customColors;
                  const isRenaming = renamingId === save.id;

                  return (
                    <div key={save.id} className={`save-item${isActive ? ' active' : ''}`}>
                      <div className="credit-item-top">
                        {isRenaming ? (
                          <div className="save-form-row" style={{ flex: 1 }}>
                            <input
                              type="text"
                              aria-label="Rename Configuration"
                              className="text-input"
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                const cleaned = renameText.trim();
                                if (!cleaned) {
                                  return;
                                }
                                const ok = onRenameSave(save.id, cleaned);
                                setRenamingId(null);
                                setStatus(
                                  ok
                                    ? { kind: 'ok', text: `Renamed preset to “${cleaned}”.` }
                                    : { kind: 'warn', text: 'Failed to persist renamed save.' },
                                );
                              }}
                            >
                              Save Name
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setRenamingId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="save-item-title-row">
                            <span className="theme-swatches" aria-hidden="true">
                              {palette.map((color, idx) => (
                                <span
                                  key={`${save.id}-swatch-${idx}`}
                                  className="theme-swatch-dot"
                                  style={{ backgroundColor: color }}
                                />
                              ))}
                            </span>
                            <strong>{save.name}</strong>
                            {isActive && <span className="brand-badge">Active</span>}
                          </div>
                        )}

                        <span className="field-value">{formatSavedTime(save.updatedAt)}</span>
                      </div>

                      <div className="chip-row">
                        <span className="pill">{save.config.profile}</span>
                        <span className="pill">{save.config.imagePreset}</span>
                        <span className="pill">
                          {save.exportSettings.resolution} • {save.exportSettings.fps}fps
                        </span>
                        <span className="pill">
                          {save.config.lyrics.enabled ? 'Lyrics On' : 'Lyrics Off'}
                        </span>
                      </div>

                      <div className="save-actions">
                        <div className="chip-row">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => onLoadSave(save)}
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              const ok = onUpdateSave(save.id);
                              setStatus(
                                ok
                                  ? {
                                      kind: 'ok',
                                      text: `Updated “${save.name}” with current studio setup.`,
                                    }
                                  : { kind: 'warn', text: 'Failed to persist updated save.' },
                              );
                            }}
                          >
                            Overwrite
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setRenamingId(save.id);
                              setRenameText(save.name);
                            }}
                          >
                            Rename
                          </button>
                        </div>

                        <div className="chip-row">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              downloadJsonFile(
                                buildSaveExportFileName(save.name),
                                serializeSavedConfigsToJson([save]),
                              );
                              setStatus({
                                kind: 'ok',
                                text: `Exported “${save.name}” as JSON.`,
                              });
                            }}
                          >
                            Export JSON
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => {
                              onDeleteSave(save.id);
                              setStatus({
                                kind: 'ok',
                                text: `Deleted saved preset “${save.name}”.`,
                              });
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
