import { useRef, useState } from 'react';
import {
  exportSessionsCsv,
  exportStoreJson,
  parseAndMergeImportJson,
} from '../engine/storage';
import type { StoreData } from '../types';

interface DataViewProps {
  store: StoreData;
  onReplaceStore: (next: StoreData) => void;
  onResetAll: () => void;
}

export function DataView({ store, onReplaceStore, onResetAll }: DataViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmStep, setConfirmStep] = useState<number>(0);

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const dateSuffix = new Date().toISOString().slice(0, 10);
    downloadFile(
      exportStoreJson(store),
      `sharpcheck-sauvegarde-${dateSuffix}.json`,
      'application/json;charset=utf-8',
    );
    setStatusMessage({
      type: 'success',
      text: `Sauvegarde JSON téléchargée (${store.sessions.length} session(s)).`,
    });
  };

  const handleExportCsv = () => {
    const dateSuffix = new Date().toISOString().slice(0, 10);
    downloadFile(
      exportSessionsCsv(store.sessions),
      `sharpcheck-historique-${dateSuffix}.csv`,
      'text/csv;charset=utf-8',
    );
    setStatusMessage({
      type: 'success',
      text: 'Tableau CSV téléchargé pour Excel / Google Sheets.',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseAndMergeImportJson(text, store);
      onReplaceStore(result.store);
      setStatusMessage({
        type: 'success',
        text: `Import réussi : ${result.addedCount} session(s) ajoutée(s), ${result.skippedCount} déjà présente(s) ou ignorée(s).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de l’import du fichier.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Données & synchronisation</h1>
        <p className="page-subtitle">
          Tes données restent stockées localement sur cet appareil. Exporte un fichier JSON pour transférer ou fusionner ton historique entre PC et téléphone.
        </p>
      </div>

      {statusMessage && (
        <div className={statusMessage.type === 'success' ? 'success-box' : 'error-box'}>
          {statusMessage.text}
        </div>
      )}

      <div className="panel page-stack">
        <h2 className="section-title">Sauvegarde et transfert</h2>
        <div className="muted-sm">
          Sessions enregistrées sur cet appareil :{' '}
          <strong className="mono">{store.sessions.length}</strong> (
          {store.sessions.filter((s) => s.mode === 'official').length} officielles)
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={handleExportJson}>
            Exporter en JSON
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            Importer / Fusionner JSON
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            Exporter en CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </div>
      </div>

      <div className="panel page-stack">
        <h2 className="section-title">Installer en application (PWA) & calibrage PC / Mobile</h2>
        <p className="muted-sm" style={{ margin: 0, lineHeight: 1.6 }}>
          Sur téléphone : ouvre l’URL déployée (Vercel / GitHub Pages) dans Safari (iOS) puis{' '}
          <strong>Partager → Sur l’écran d’accueil</strong>, ou dans Chrome (Android) puis{' '}
          <strong>Menu ⋮ → Installer l’application</strong>. Elle fonctionne ensuite même hors-ligne.
        </p>
        <p className="muted-sm" style={{ margin: 0, lineHeight: 1.6 }}>
          Un écran tactile ajoute naturellement environ 40 à 50 ms de latence par rapport à un clavier/souris. SharpCheck applique une compensation automatique de <strong>+45 ms</strong> sur mobile et calcule ta baseline en priorité sur le même type d’appareil.
        </p>
      </div>

      <div className="panel page-stack">
        <h2 className="section-title">Zone de réinitialisation</h2>
        <p className="muted-sm" style={{ margin: 0 }}>
          Efface toutes les sessions stockées dans ce navigateur. Pense à exporter en JSON avant.
        </p>
        {confirmStep === 0 && (
          <div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmStep(1)}
            >
              Effacer toutes les données locales
            </button>
          </div>
        )}
        {confirmStep === 1 && (
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.88rem', color: '#FECDD3' }}>
              Confirmer la suppression définitive de {store.sessions.length} session(s) ?
            </span>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                onResetAll();
                setConfirmStep(0);
                setStatusMessage({
                  type: 'success',
                  text: 'Toutes les données locales ont été effacées.',
                });
              }}
            >
              Oui, tout effacer
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirmStep(0)}
            >
              Annuler
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
