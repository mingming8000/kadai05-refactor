// Node.js に入っている SQLite（node:sqlite）の型
//   @types/node（v20）にはまだないので、lib/server/db.ts で使う分だけ書いておく（js-app の ts/node-sqlite.d.ts と同じ）
declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string, options?: { readOnly?: boolean; timeout?: number });
    prepare(sql: string): {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      all(...params: (string | number)[]): Record<string, any>[];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      get(...params: (string | number)[]): Record<string, any> | undefined;
    };
    close(): void;
  }
}
