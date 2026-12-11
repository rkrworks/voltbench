import React, { useState } from 'react';
import { Copy, Download, Share2, Upload, X } from 'lucide-react';
import {
  buildShareProjectUrl,
  decodeProjectFromToken,
  SharedProjectPayload,
} from '../../engine/shareProject';
import { useLabStore } from '../../store/labStore';

interface ShareProjectModalProps {
  open: boolean;
  onClose: () => void;
}

export const ShareProjectModal: React.FC<ShareProjectModalProps> = ({ open, onClose }) => {
  const {
    components,
    wires,
    psu,
    fg,
    dmm,
    scope,
    myrio,
    simulation,
    activeExperimentId,
    projectMetadata,
    updateProjectMetadata,
    openSharedPreview,
    pushToast,
  } = useLabStore();

  const [importInput, setImportInput] = useState('');

  if (!open) return null;

  const buildPayload = (): SharedProjectPayload => ({
    version: 2,
    metadata: { ...projectMetadata, createdAt: new Date().toISOString() },
    experimentId: activeExperimentId,
    components,
    wires,
    psu,
    fg,
    dmm,
    scope,
    myrio,
    snapshot: {
      timestamp: simulation.timestamp,
      dmmDisplay: simulation.dmm.display,
      psuACurrent: simulation.psuACurrent,
      psuBCurrent: simulation.psuBCurrent,
      converged: simulation.converged,
    },
  });

  const handleCopyShareUrl = async () => {
    const url = buildShareProjectUrl(buildPayload());
    try {
      await navigator.clipboard.writeText(url);
      pushToast('success', 'Copied compressed Shareable Project URL to clipboard.');
    } catch {
      pushToast('info', 'Share URL generated cleanly.');
    }
  };

  const handleDownloadBundle = () => {
    const payload = buildPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectMetadata.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'voltbench-project'}.voltbench.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported .voltbench.json project file.');
  };

  const handlePreviewLinkOrJson = () => {
    const decoded = decodeProjectFromToken(importInput);
    if (!decoded) {
      pushToast('error', 'Invalid or malformed VoltBench project link / JSON.');
      return;
    }
    openSharedPreview(decoded);
    setImportInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share Circuit Project"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-frame border border-bench-border-strong bg-bench-surface p-4 text-xs shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-bench-border pb-2.5">
          <div className="flex items-center gap-2 font-semibold text-bench-ink">
            <Share2 className="h-4 w-4 text-bench-accent" />
            Shareable Circuit Project
          </div>
          <button onClick={onClose} aria-label="Close Share Dialog" className="text-bench-muted hover:text-bench-ink">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-bench-muted">Project Title</label>
            <input
              type="text"
              value={projectMetadata.title}
              onChange={(e) => updateProjectMetadata({ title: e.target.value })}
              className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 text-bench-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-bench-muted">Author</label>
              <input
                type="text"
                value={projectMetadata.author}
                onChange={(e) => updateProjectMetadata({ author: e.target.value })}
                className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 text-bench-ink"
              />
            </div>
            <div className="rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 font-mono text-[10.5px] text-bench-muted">
              <div>Parts: <strong className="text-bench-ink">{components.length}</strong> • Wires: <strong className="text-bench-ink">{wires.length}</strong></div>
              <div>DMM: <strong className="text-bench-accent">{simulation.dmm.display}</strong></div>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-bench-muted">Description</label>
            <textarea
              rows={2}
              value={projectMetadata.description}
              onChange={(e) => updateProjectMetadata({ description: e.target.value })}
              className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 text-bench-ink"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleCopyShareUrl}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-sharp bg-bench-accent px-3 py-2 font-semibold text-white hover:bg-bench-accent-hover"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Shareable Link (#project=)
            </button>
            <button
              onClick={handleDownloadBundle}
              className="flex items-center justify-center gap-1.5 rounded-sharp border border-bench-border bg-bench-panel px-3 py-2 font-medium text-bench-ink hover:border-bench-accent"
            >
              <Download className="h-3.5 w-3.5" /> Export Bundle
            </button>
          </div>

          <div className="border-t border-bench-border pt-3">
            <label className="block text-[11px] font-medium text-bench-ink">
              Open Classmate&apos;s Project Link or JSON (Read-Only Preview)
            </label>
            <div className="mt-1 flex gap-1.5">
              <input
                type="text"
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="Paste https://.../#project=... or JSON"
                className="flex-1 rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 text-bench-ink"
              />
              <button
                onClick={handlePreviewLinkOrJson}
                disabled={!importInput.trim()}
                className="flex items-center gap-1 rounded-sharp border border-bench-accent bg-bench-accent-soft px-3 py-1.5 font-semibold text-bench-accent hover:bg-bench-accent hover:text-white disabled:opacity-45"
              >
                <Upload className="h-3.5 w-3.5" /> Preview
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
