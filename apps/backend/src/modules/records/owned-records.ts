import type { RequestHandler, Router } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { clientOf, getAuth } from '../../middleware/authentication.js';
import { AppError } from '../../utils/app-error.js';
import * as records from '../../utils/records.js';
import type { RecordType, StoredRecord } from '../../utils/records.js';
import { changedMeanwhile } from '../../utils/rows.js';
import { idParam, validate } from '../../utils/validate.js';
import type { AuthContext } from '../auth/auth.types.js';

export const versionSchema = z.object({ version: z.number().int().min(1) });

/** What the records belong to, such as a policy or a vehicle. */
interface Owner {
  /** Throws a 404 if it does not exist in this person's family. */
  assertExists(auth: AuthContext, id: string): Promise<unknown>;
  /** `event` is for example `payments_added`. */
  audit(db: pg.PoolClient, auth: AuthContext, event: string, id: string, ip: string): Promise<void>;
}

/** Adding, changing and deleting the records of something, with a check of who owns it. */
export class OwnedRecords<Name extends string> {
  constructor(
    private readonly pool: pg.Pool,
    readonly types: Record<Name, RecordType>,
    private readonly owner: Owner,
  ) {}

  /** All kinds. Ask for the owner first: this does not check whether it exists. */
  async all(auth: AuthContext, ownerId: string): Promise<Record<Name, StoredRecord[]>> {
    const lists = await Promise.all(
      this.names.map(
        async (name) =>
          [name, await records.listRecords(this.pool, this.listOf(auth, ownerId, name))] as const,
      ),
    );
    return Object.fromEntries(lists) as Record<Name, StoredRecord[]>;
  }

  /** `POST /:id/<kind>`, and `PUT` and `DELETE /:id/<kind>/:recordId`. */
  addRoutes(router: Router, ...allowed: RequestHandler[]): void {
    for (const name of this.names) {
      const { item } = this.types[name];
      router.post(`/:id/${name}`, ...allowed, async (req, res) => {
        const input = validate(item, req.body);
        const id = await this.add(getAuth(req), idParam(req), name, input, clientOf(req).ip);
        res.status(201).json({ data: { id } });
      });
      router.put(`/:id/${name}/:recordId`, ...allowed, async (req, res) => {
        const { version } = validate(versionSchema, req.body);
        const input = validate(item, req.body);
        const record = { id: idParam(req, 'recordId'), version };
        await this.update(getAuth(req), idParam(req), name, record, input, clientOf(req).ip);
        res.status(204).end();
      });
      router.delete(`/:id/${name}/:recordId`, ...allowed, async (req, res) => {
        const recordId = idParam(req, 'recordId');
        await this.remove(getAuth(req), idParam(req), name, recordId, clientOf(req).ip);
        res.status(204).end();
      });
    }
  }

  private get names(): Name[] {
    return Object.keys(this.types) as Name[];
  }

  private listOf({ user }: AuthContext, ownerId: string, name: Name) {
    return { type: this.types[name], familyId: user.familyId, ownerId };
  }

  private async add(
    auth: AuthContext,
    ownerId: string,
    name: Name,
    input: Record<string, unknown>,
    ip: string,
  ): Promise<string> {
    await this.owner.assertExists(auth, ownerId);
    return withTransaction(this.pool, async (db) => {
      const id = await records.insertRecord(db, this.listOf(auth, ownerId, name), input);
      await this.owner.audit(db, auth, `${name}_added`, ownerId, ip);
      return id;
    });
  }

  private async update(
    auth: AuthContext,
    ownerId: string,
    name: Name,
    { id, version }: { id: string; version: number },
    input: Record<string, unknown>,
    ip: string,
  ): Promise<void> {
    await this.owner.assertExists(auth, ownerId);
    await withTransaction(this.pool, async (db) => {
      const list = this.listOf(auth, ownerId, name);
      if (!(await records.updateRecord(db, list, id, version, input))) throw changedMeanwhile();
      await this.owner.audit(db, auth, `${name}_updated`, ownerId, ip);
    });
  }

  private async remove(
    auth: AuthContext,
    ownerId: string,
    name: Name,
    id: string,
    ip: string,
  ): Promise<void> {
    await this.owner.assertExists(auth, ownerId);
    await withTransaction(this.pool, async (db) => {
      if (!(await records.deleteRecord(db, this.listOf(auth, ownerId, name), id))) {
        throw new AppError(404, 'NOT_FOUND', 'This record was not found.');
      }
      await this.owner.audit(db, auth, `${name}_deleted`, ownerId, ip);
    });
  }
}
