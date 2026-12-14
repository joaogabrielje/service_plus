"use client";
import React, { useCallback, useEffect, useState } from "react";
import { InviteUserForm } from "@/components/invite-user-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Shield } from "lucide-react";
import { usePermissions } from "@/lib/usePermissions";

function UsersList({ refreshKey }: { refreshKey: number }) {
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string }>>([]);
  useEffect(() => {
    fetch("/api/users")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setUsers(Array.isArray(data) ? data : []));
  }, [refreshKey]);
  return (
    <div className="p-6">
      {users.length === 0 ? (
        <p className="text-muted-foreground">Nenhum usuário cadastrado ainda.</p>
      ) : (
        <ul className="space-y-3">
          {users.map((user) => (
            <li key={user.id} className="border rounded p-3 flex flex-col">
              <span className="font-semibold">{user.name}</span>
              <span className="text-xs text-muted-foreground">{user.email}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function NewUserPage() {
  const permissions = usePermissions();
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  if (!permissions.canManageUsers) {
    return (
      <Alert>
        <Shield className="h-4 w-4" />
        <AlertDescription>Apenas administradores da empresa podem cadastrar usuários.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="p-8 flex flex-col md:flex-row gap-8 items-stretch justify-center">
      <div className="w-full md:w-1/2">
        <InviteUserForm onCreated={refresh} />
      </div>
      <div className="w-full md:w-1/2 overflow-y-auto">
        <h2 className="text-2xl font-bold mb-4">Usuários da Empresa</h2>
        <UsersList refreshKey={refreshKey} />
      </div>
    </div>
  );
}
