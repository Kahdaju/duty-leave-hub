import { useState, type FormEvent } from "react";
import { Loader2, UserRoundPlus, UserRoundPen } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/useToast";
import { useCreatePersonnel, useUpdatePersonnel } from "@/hooks/useDutyData";
import type { Personnel } from "@/lib/types";

const MAX_NAME = 80;
const MAX_ROLE = 80;

/**
 * Add / edit a personnel record.
 * Mount it only while open (with a `key`) so the fields start from the
 * selected person every time.
 */
export function PersonnelFormDialog({
  person,
  onClose,
}: {
  person: Personnel | null;
  onClose: () => void;
}) {
  const create = useCreatePersonnel();
  const update = useUpdatePersonnel();
  const { toast } = useToast();

  const [name, setName] = useState(person?.name ?? "");
  const [role, setRole] = useState(person?.role ?? "");
  const [active, setActive] = useState(person?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  const pending = create.isPending || update.isPending;
  const editing = person !== null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedRole = role.trim() || null;

    if (!trimmedName) {
      setError("Enter the person's name.");
      return;
    }

    setError(null);
    try {
      if (person) {
        await update.mutateAsync({
          id: person.id,
          patch: { name: trimmedName, role: trimmedRole, active },
        });
        toast({ title: "Personnel updated", description: trimmedName });
      } else {
        await create.mutateAsync({ name: trimmedName, role: trimmedRole, active: true });
        toast({ title: "Added to the roster", description: trimmedName });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Please try again.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} noValidate className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {editing ? "Edit personnel" : "Add personnel"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Update this person's name, role or roster status."
                : "Add someone to the roster so leave can be requested for them."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="personnel-name">Name</Label>
            <Input
              id="personnel-name"
              value={name}
              maxLength={MAX_NAME}
              autoComplete="off"
              placeholder="e.g. Alex Rivera"
              required
              aria-invalid={Boolean(error)}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="personnel-role">Role (optional)</Label>
            <Input
              id="personnel-role"
              value={role}
              maxLength={MAX_ROLE}
              autoComplete="off"
              placeholder="e.g. Operator, Dispatcher, Team Lead"
              onChange={(event) => setRole(event.target.value)}
            />
          </div>

          {editing && (
            <div className="flex items-center justify-between gap-4 rounded-xl border px-4 py-3">
              <div>
                <Label htmlFor="personnel-active">Active on roster</Label>
                <p className="mt-1 text-sm text-muted-foreground">
                  Inactive people stay in the history but can't be picked for new requests.
                </p>
              </div>
              <Switch id="personnel-active" checked={active} onCheckedChange={setActive} />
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
            <Button type="submit" disabled={pending}>
              {pending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : editing ? (
                <UserRoundPen aria-hidden />
              ) : (
                <UserRoundPlus aria-hidden />
              )}
              {editing ? "Save changes" : "Add to roster"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default PersonnelFormDialog;
