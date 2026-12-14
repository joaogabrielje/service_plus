"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";
import { CustomerForm } from "@/components/customer-form";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Array<{ id: string; name: string; email: string | null; city?: string | null }>>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    fetch("/api/customers")
      .then(res => (res.ok ? res.json() : { customers: [] }))
      .then(data => setCustomers(data.customers || []));
  }, [refreshKey]);

  return (
    <div className="p-8 min-h-screen flex flex-col md:flex-row gap-8 items-stretch justify-center">
      {/* Card de cadastro à esquerda */}
      <div className="w-full md:w-1/2 h-full flex flex-col justify-center items-stretch">
        <CustomerForm onCreated={() => setRefreshKey(k => k + 1)} />
      </div>
      {/* Card de listagem à direita */}
      <div className="w-full md:w-1/2 h-full flex flex-col overflow-y-auto">
        <Card className="w-full h-full flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-6 w-6 text-primary" />
              <CardTitle>Histórico de Clientes</CardTitle>
            </div>
            <CardDescription>
              Clientes da sua empresa ·{" "}
              <Link href="/dashboard/customers/new" className="underline">novo cliente em tela cheia</Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {customers.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 py-8">
                <span className="text-muted-foreground">Nenhum cliente cadastrado ainda.</span>
                <Button type="button" variant="outline" onClick={() => setRefreshKey(k => k + 1)}>
                  Atualizar
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {customers.map(c => (
                  <li key={c.id} className="border rounded p-3 flex flex-col">
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-xs text-muted-foreground">{[c.email, c.city].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
