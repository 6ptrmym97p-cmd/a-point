import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { alive, create, db } from '../db/db';
import { Button, Chip, Input } from './controls';

/** Kaasboeren als chips, de laatst gebruikte eerst. Een nieuwe kaasboer typ je er direct bij. */
export function ShopPicker({
  value,
  onChange,
  newName,
  onNewName,
}: {
  value?: string;
  onChange: (id: string | undefined) => void;
  newName: string;
  onNewName: (name: string) => void;
}) {
  const shops = useLiveQuery(async () => {
    const [all, purchases] = await Promise.all([db.shops.toArray(), db.purchases.orderBy('date').reverse().toArray()]);
    const order = new Map<string, number>();
    alive(purchases).forEach((p, i) => p.shopId && !order.has(p.shopId) && order.set(p.shopId, i));
    return alive(all).sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9) || a.name.localeCompare(b.name, 'nl'));
  }, []);
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {shops?.map((s) => (
          <Chip
            key={s.id}
            size="lg"
            selected={value === s.id}
            onClick={() => {
              setAdding(false);
              onNewName('');
              onChange(value === s.id ? undefined : s.id);
            }}
          >
            {s.name}
          </Chip>
        ))}
        <Chip
          size="lg"
          selected={adding}
          onClick={() => {
            setAdding(true);
            onChange(undefined);
          }}
        >
          <span className="inline-flex items-center gap-1">
            <Plus size={18} /> Nieuw
          </span>
        </Chip>
      </div>
      {adding && (
        <div className="flex gap-2">
          <Input value={newName} onChange={(e) => onNewName(e.target.value)} placeholder="Naam van de kaasboer" autoCapitalize="words" autoFocus />
          <Button variant="secondary" size="md" className="h-12" onClick={() => (setAdding(false), onNewName(''))}>
            Annuleer
          </Button>
        </div>
      )}
    </div>
  );
}

export async function resolveShop(shopId: string | undefined, newName: string): Promise<string | undefined> {
  const name = newName.trim();
  if (!name) return shopId;
  const existing = alive(await db.shops.toArray()).find((s) => s.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  return (await create(db.shops, { name })).id;
}
