"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, Users } from "lucide-react";
import { CustomerForm } from "@/components/customer-form";

type CustomerRow = { id: string; name: string; email: string | null; city?: string | null };

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    setError("");
    fetch("/api/customers")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Erro ao carregar clientes");
        setCustomers(data.customers || []);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setIsLoading(false));
  }, [refreshKey]);

  const term = search.trim().toLowerCase();
  const visible = term
    ? customers.filter((c) => [c.name, c.email, c.city].some((v) => v?.toLowerCase().includes(term)))
    : customers;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Clientes</h1>
        <p className="text-muted-foreground">Cadastre clientes e veja quem já está na sua empresa</p>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <CustomerForm onCreated={() => setRefreshKey((k) => k + 1)} />
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-6 w-6 text-primary" />
              <CardTitle>Clientes cadastrados</CardTitle>
            </div>
            <CardDescription>
              {isLoading ? "Carregando..." : `${customers.length} ${customers.length === 1 ? "cliente" : "clientes"}`} ·{" "}
              <Link href="/dashboard/customers/new" className="underline">novo cliente em tela cheia</Link>
            </CardDescription>
            {customers.length > 0 && (
              <div className="relative pt-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 mt-1 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nome, e-mail ou cidade"
                  className="pl-9"
                />
              </div>
            )}
          </CardHeader>
          <CardContent className="xl:max-h-[70vh] overflow-y-auto">
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : error || customers.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 py-8">
                <span className="text-muted-foreground">{error || "Nenhum cliente cadastrado ainda."}</span>
                <Button type="button" variant="outline" onClick={() => setRefreshKey((k) => k + 1)}>
                  Atualizar
                </Button>
              </div>
            ) : visible.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">Nenhum cliente encontrado para essa busca.</p>
            ) : (
              <ul className="divide-y divide-border">
                {visible.map((c) => (
                  <li key={c.id} className="flex flex-col py-3">
                    <span className="font-semibold break-words">{c.name}</span>
                    <span className="text-xs text-muted-foreground break-words">
                      {[c.email, c.city].filter(Boolean).join(" · ") || "Sem e-mail ou cidade"}
                    </span>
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
