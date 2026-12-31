import { useMemo, useState, type ChangeEvent } from "react";
import { Loader2, UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useImportPersonnel, usePersonnel } from "@/hooks/useDutyData";
import { useToast } from "@/hooks/useToast";
import { parsePersonnelCsv, type CsvImportRow } from "@/lib/csv";

const MAX_FILE_BYTES = 512 * 1024;

/**
 * Admin dialog for adding several people at once from a CSV file (or pasted
 * CSV text). Rows are previewed first; people already on the roster and
 * duplicate rows inside the file are skipped.
 */
export function PersonnelImportDialog({ onClose }: { onClose: () => void }) {
  const { data: personnel = [] } = usePersonnel();
  const importPersonnel = useImportPersonnel();
  const { toast } = useToast();

  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const parsed = useMemo(() => (text.trim() ? parsePersonnelCsv(text) : null), [text]);

  const existingNames = useMemo(
    () => new Set(personnel.map((person) => person.name.trim().toLowerCase())),
    [personnel],
  );

  const analysis = useMemo(() => {
    if (!parsed) return null;
    const already: CsvImportRow[] = [];
    const duplicates: CsvImportRow[] = [];
    const fresh: CsvImportRow[] = [];
    const seen = new Set<string>();

    for (const row of parsed.rows) {
      const key = row.name.toLowerCase();
      if (existingNames.has(key)) {
        already.push(row);
      } else if (seen.has(key)) {
        duplicates.push(row);
      } else {
        seen.add(key);
        fresh.push(row);
      }
    }
    return { fresh, already, duplicates };
  }, [parsed, existingNames]);

  const pending = importPersonnel.isPending;

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset the input so choosing the same file again still fires onChange.
    event.target.value = "";
    if (!file) return;

    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is larger than 512 KB. A CSV of names should be much smaller — check you picked the right file.");
      return;
    }

    setReading(true);
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
    } catch {
      setError("Could not read that file. Try pasting the CSV text instead.");
    } finally {
      setReading(false);
    }
  };

  const handleImport = async () => {
    if (!analysis || analysis.fresh.length === 0) return;
    setError(null);
    try {
      const added = await importPersonnel.mutateAsync(
        analysis.fresh.map((row) => ({ name: row.name, role: row.role })),
      );
      toast({
        title: `Added ${added.length} ${added.length === 1 ? "person" : "people"} to the roster`,
        description:
          added.slice(0, 4).map((person) => person.name).join(", ") +
          (added.length > 4 ? ` and ${added.length - 4} more` : ""),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import the roster. Please try again.");
    }
  };

  const freshCount = analysis?.fresh.length ?? 0;

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Import personnel from CSV</DialogTitle>
          <DialogDescription>
            Upload or paste a CSV with a <span className="font-medium text-foreground">name</span> column and an
            optional <span className="font-medium text-foreground">role</span> / rank column. People who are
            already on the roster are skipped.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="personnel-csv-file">CSV file</Label>
            <Input
              id="personnel-csv-file"
              type="file"
              accept=".csv,text/csv,text/plain"
              disabled={pending || reading}
              onChange={(event) => void handleFile(event)}
              className="cursor-pointer"
            />
            <p className="text-xs text-muted-foreground">
              {reading
                ? "Reading file…"
                : fileName
                  ? `Loaded ${fileName}`
                  : "Columns can be name + role (role is also matched as rank, position, appointment or title)."}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="personnel-csv-text">…or paste the CSV text</Label>
            <Textarea
              id="personnel-csv-text"
              value={text}
              rows={5}
              spellCheck={false}
              disabled={pending}
              placeholder={"name,role\nAhmad Rizal,DRC\nSiti Nurhaliza,WO1"}
              className="font-mono text-xs"
              onChange={(event) => {
                setText(event.target.value);
                setFileName(null);
                setError(null);
              }}
            />
          </div>
        </div>

        {parsed && analysis && (
          <div className="grid gap-3 rounded-xl border bg-muted/30 p-4 text-sm" aria-live="polite">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <p className="font-semibold">Preview</p>
              <span className="font-medium text-teal-800 dark:text-teal-200">
                {freshCount} to add
              </span>
              {analysis.already.length > 0 && (
                <span className="text-muted-foreground">{analysis.already.length} already on the roster</span>
              )}
              {analysis.duplicates.length > 0 && (
                <span className="text-muted-foreground">
                  {analysis.duplicates.length} duplicate {analysis.duplicates.length === 1 ? "row" : "rows"} in the file
                </span>
              )}
              {parsed.issues.length > 0 && (
                <span className="text-rose-700 dark:text-rose-300">
                  {parsed.issues.length} {parsed.issues.length === 1 ? "row" : "rows"} skipped
                </span>
              )}
            </div>

            {freshCount > 0 ? (
              <ul className="max-h-48 overflow-y-auto rounded-lg border bg-background">
                {analysis.fresh.map((row, index) => (
                  <li
                    key={`${row.name}-${index}`}
                    className="flex items-center justify-between gap-3 border-b px-3 py-1.5 text-sm last:border-b-0"
                  >
                    <span className="font-medium">{row.name}</span>
                    {row.role && <span className="text-muted-foreground">{row.role}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">
                {parsed.rows.length === 0
                  ? "No people found in that CSV."
                  : "Nothing new to add — everyone in the CSV is already on the roster."}
              </p>
            )}

            {analysis.already.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Already on the roster (skipped):{" "}
                {analysis.already.slice(0, 6).map((row) => row.name).join(", ")}
                {analysis.already.length > 6 ? `, +${analysis.already.length - 6} more` : ""}
              </p>
            )}

            {parsed.issues.length > 0 && (
              <div className="text-xs text-rose-800 dark:text-rose-200">
                <p className="font-semibold">Rows skipped</p>
                <ul className="mt-1 grid gap-0.5">
                  {parsed.issues.slice(0, 5).map((issue) => (
                    <li key={`${issue.line}-${issue.reason}`}>
                      Line {issue.line}: {issue.reason}
                      {issue.raw ? ` (${issue.raw})` : ""}
                    </li>
                  ))}
                  {parsed.issues.length > 5 && <li>+{parsed.issues.length - 5} more</li>}
                </ul>
              </div>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleImport()} disabled={pending || freshCount === 0}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <UserRoundPlus aria-hidden />}
            {pending
              ? "Adding…"
              : freshCount > 0
                ? `Add ${freshCount} ${freshCount === 1 ? "person" : "people"}`
                : "Add people"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default PersonnelImportDialog;
