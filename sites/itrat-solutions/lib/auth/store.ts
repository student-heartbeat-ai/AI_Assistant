// What the sign-in system needs from a database. The adapter for another
// database (SQL Server, MongoDB) would implement this same interface.
import "server-only";
import type { Role } from "./roles";
import { postgresStore } from "./store-postgres";

export type User = {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
};
export type UserWithPassword = User & { passwordHash: string };
export type NewUser = { email: string; name: string; role: Role; passwordHash: string; createdBy: string };

export interface Store {
  findByEmail(email: string): Promise<UserWithPassword | null>;
  findById(id: string): Promise<UserWithPassword | null>;
  listUsers(): Promise<User[]>;
  /** False if the email is already used. */
  createUser(user: NewUser): Promise<boolean>;
  setActive(id: string, active: boolean): Promise<void>;
  setPassword(id: string, passwordHash: string, mustChange: boolean): Promise<void>;
  createSession(tokenHash: string, userId: string, expires: Date): Promise<void>;
  /** The signed-in user, if the session is current and the account active. */
  findBySession(tokenHash: string): Promise<User | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteSessions(userId: string): Promise<void>;
  /** Records an attempt and counts recent failures, including this one. */
  startAttempt(email: string, ip: string, since: Date): Promise<{ id: string; fromIp: number; total: number }>;
  markSuccess(attemptId: string): Promise<void>;
}

export function store(): Store {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresStore;
}
