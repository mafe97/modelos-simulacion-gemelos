import { Pool } from "pg";

const g = globalThis as unknown as { __pool?: Pool };
export const pool: Pool =
  g.__pool ??
  (g.__pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgres://gemelo:gemelo@localhost:5433/gemelo_ot", max: 8 }));

export async function q<T = any>(text: string, params: any[] = []): Promise<T[]> {
  return (await pool.query(text, params)).rows as T[];
}
