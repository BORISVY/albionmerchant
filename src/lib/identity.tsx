import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LogIn, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearActor, readActor, storeActor } from "@/lib/actor";

type IdentityContextValue = {
  name: string | null;
  /** Abre o diálogo para trocar o nome. */
  rename: () => void;
  /** Encerra a identificação e pede o nome novamente. */
  forget: () => void;
};

const IdentityContext = createContext<IdentityContextValue>({ name: null, rename: () => {}, forget: () => {} });

export function useIdentity() {
  return useContext(IdentityContext);
}

function cleanName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    const stored = readActor();
    if (stored) setName(stored);
    setReady(true);
  }, []);

  const rename = useCallback(() => {
    setDraft(name ?? "");
    setEditing(true);
  }, [name]);

  const forget = useCallback(() => {
    clearActor();
    setName(null);
    setDraft("");
    setEditing(true);
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = cleanName(draft);
    if (value.length < 2) {
      toast.error("Digite ao menos 2 caracteres no seu nome.");
      return;
    }
    if (value.length > 40) {
      toast.error("Use no máximo 40 caracteres.");
      return;
    }
    storeActor(value);
    setName(value);
    setEditing(false);
    toast.success(`Sessão identificada como ${value}.`);
  }

  const open = ready && (!name || editing);

  return (
    <IdentityContext.Provider value={{ name, rename, forget }}>
      {children}
      <Dialog open={open} onOpenChange={(value) => { if (!value && name) setEditing(false); }}>
        <DialogContent
          showClose={Boolean(name)}
          className="sm:max-w-md"
          onEscapeKeyDown={(event) => { if (!name) event.preventDefault(); }}
          onPointerDownOutside={(event) => { if (!name) event.preventDefault(); }}
        >
          <DialogHeader>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-primary/40 bg-primary/10 shadow-glow">
              <UserRound className="h-5 w-5 text-primary" />
            </div>
            <DialogTitle>{name ? "Trocar de usuário" : "Quem está usando o painel?"}</DialogTitle>
            <DialogDescription>
              Seu nome é pedido a cada nova sessão do navegador e fica registrado em cada cotação, pedido,
              alteração e build. Assim vocês sabem exatamente quem fez cada coisa.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="field">
              <Label htmlFor="actor-name">Seu nome</Label>
              <Input
                id="actor-name"
                autoFocus
                required
                minLength={2}
                maxLength={40}
                placeholder="Ex.: João"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <div className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <p>
                O nome fica salvo apenas nesta sessão do navegador. Não é login: qualquer pessoa com acesso ao
                painel continua podendo ver e editar os dados.
              </p>
            </div>
            <div className="flex gap-2">
              <Button type="submit">
                <LogIn />
                {name ? "Trocar usuário" : "Entrar no painel"}
              </Button>
              {name && (
                <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </IdentityContext.Provider>
  );
}
