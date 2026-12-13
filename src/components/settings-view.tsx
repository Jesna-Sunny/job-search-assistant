"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Download, Plus, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { getDb, getSettings } from "@/lib/db";
import {
  deleteAllData,
  exportBackup,
  MAX_BACKUP_BYTES,
  parseBackup,
  restoreBackup,
} from "@/lib/backup";
import { DEFAULT_TARGET_LOCATIONS, DEFAULT_TARGET_TITLES, type Settings } from "@/lib/types";
import { Badge, Button, Card, CardTitle } from "./ui";

export function SettingsView() {
  const settings = useLiveQuery(() => getSettings(), []);
  if (!settings) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  return (
    <div className="flex flex-col gap-6">
      <TargetsCard settings={settings} />
      <AiModeCard />
      <DataCard />
    </div>
  );
}

async function saveSettings(patch: Partial<Settings>) {
  const current = await getSettings();
  await getDb().settings.put({ ...current, ...patch, id: "settings" });
}

function ListEditor({
  label,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
}) {
  const [value, setValue] = useState("");
  function add(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim().replace(/\s+/g, " ");
    if (!v || v.length > 100 || items.length >= 50) return;
    if (!items.some((i) => i.toLowerCase() === v.toLowerCase())) onChange([...items, v]);
    setValue("");
  }
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-1 pl-3 pr-1.5 text-sm"
          >
            {item}
            <button
              onClick={() => onChange(items.filter((i) => i !== item))}
              className="rounded-full p-0.5 text-muted hover:bg-border hover:text-text"
              aria-label={`Remove ${item}`}
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {items.length === 0 && <span className="text-sm text-muted">None</span>}
      </div>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={100}
          placeholder={placeholder}
          aria-label={`Add to ${label}`}
          className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <Button type="submit" variant="secondary" disabled={!value.trim()}>
          <Plus className="size-4" /> Add
        </Button>
      </form>
    </div>
  );
}

function TargetsCard({ settings }: { settings: Settings }) {
  return (
    <Card>
      <CardTitle hint="Used to build your job searches in Find Jobs.">Job search targets</CardTitle>
      <div className="flex flex-col gap-6">
        <ListEditor
          label="Job titles"
          items={settings.targetTitles}
          onChange={(targetTitles) => saveSettings({ targetTitles })}
          placeholder="e.g. DevOps Engineer"
        />
        <ListEditor
          label="Locations"
          items={settings.targetLocations}
          onChange={(targetLocations) => saveSettings({ targetLocations })}
          placeholder="e.g. Stockholm, Sweden"
        />
        <div>
          <Button
            variant="ghost"
            onClick={() =>
              saveSettings({
                targetTitles: [...DEFAULT_TARGET_TITLES],
                targetLocations: [...DEFAULT_TARGET_LOCATIONS],
              })
            }
          >
            <RotateCcw className="size-4" /> Reset to my profile defaults
          </Button>
        </div>
      </div>
    </Card>
  );
}

function AiModeCard() {
  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-base font-semibold tracking-tight">AI mode</h2>
        <Badge tone="success">Free</Badge>
      </div>
      <p className="text-sm text-muted">
        The app prepares a ready-made prompt. You paste it into your normal Claude chat at
        claude.ai, then paste Claude&apos;s answer back here. No API key, no cost. Automatic
        mode with a paid Anthropic API key can be added later, if you ever want it.
      </p>
    </Card>
  );
}

function DataCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function doExport() {
    const backup = await exportBackup(getDb());
    const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `job-assistant-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ tone: "ok", text: "Backup downloaded. It contains your CV, so keep it private." });
  }

  async function doImport(file: File) {
    setMessage(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setMessage({ tone: "error", text: "This file is too large to be a backup." });
      return;
    }
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      setMessage({ tone: "error", text: parsed.error });
      return;
    }
    if (!window.confirm("Restore this backup? All data currently on this device will be replaced.")) {
      return;
    }
    await restoreBackup(getDb(), parsed.backup);
    setMessage({ tone: "ok", text: "Backup restored." });
  }

  async function doDelete() {
    if (!window.confirm("Delete ALL data on this device: your CV, skills, jobs and settings? This cannot be undone.")) {
      return;
    }
    await deleteAllData(getDb());
    setMessage({ tone: "ok", text: "All data deleted from this device." });
  }

  return (
    <Card>
      <CardTitle hint="Everything is stored in this browser on this device. Clearing your browser data deletes it, so download a backup now and then. Syncing between your phone and computer comes in a later phase.">
        Your data
      </CardTitle>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={doExport}>
          <Download className="size-4" /> Download backup
        </Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>
          <Upload className="size-4" /> Restore backup
        </Button>
        <Button variant="danger" onClick={doDelete}>
          <Trash2 className="size-4" /> Delete all data
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void doImport(f);
            e.target.value = "";
          }}
        />
      </div>
      {message && (
        <p
          role="status"
          className={`mt-4 rounded-xl px-4 py-3 text-sm ${
            message.tone === "ok" ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
          }`}
        >
          {message.text}
        </p>
      )}
    </Card>
  );
}
