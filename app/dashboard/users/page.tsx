"use client";
import React from "react";
import Link from "next/link";
import { ReadonlyWrapper } from "@/components/readonly-wrapper";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { usePermissions } from "@/lib/usePermissions";

type UserRow = { id: string; name: string | null; email: string | null; role?: string | null };

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Dono",
  ADMIN: "Administrador",
  EMPLOYEE: "Funcionário",
  EXTERNAL: "Externo",
};

export default function UsersPage() {
  const { canManageUsers } = usePermissions();
  const [users, setUsers] = React.useState<UserRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    fetch("/api/users")
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error((data && data.error) || "Erro ao carregar usuários");
        setUsers(Array.isArray(data) ? data : []);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Usuários</h1>
          <p className="text-muted-foreground">Pessoas ativas na sua empresa</p>
        </div>
        {canManageUsers && (
          <div className="flex flex-wrap gap-2">
            <ReadonlyWrapper message="Você precisa estar vinculado a uma organização para criar novos usuários.">
              <Button asChild>
                <Link href="/dashboard/users/new">+ Novo usuário</Link>
              </Button>
            </ReadonlyWrapper>
            <ReadonlyWrapper message="Você precisa estar vinculado a uma organização para vincular outros usuários.">
              <Button asChild variant="outline">
                <Link href="/dashboard/users/link">Vincular usuário à empresa</Link>
              </Button>
            </ReadonlyWrapper>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de usuários</CardTitle>
          <CardDescription>
            {isLoading ? "Carregando..." : `${users.length} ${users.length === 1 ? "pessoa" : "pessoas"}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : error ? (
            <p className="py-8 text-center text-muted-foreground">{error}</p>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">Nenhum usuário cadastrado ainda.</p>
          ) : (
            <ul className="divide-y divide-border">
              {users.map((user) => (
                <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{user.name || user.email}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  {user.role && <Badge variant="secondary">{ROLE_LABELS[user.role] ?? user.role}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
