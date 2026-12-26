/** Which projects there are on this computer, and where. */
import { nameIn, whyOtherIn } from '#backend/files/in-any.ts';
import { know } from '#backend/files/known.ts';
import { isProject } from '#backend/files/look.ts';
import { Refused } from './refusal.ts';

export interface Folder {
  /** What the project is called in addresses. */
  readonly id: string;
  readonly folder: string;
}
interface Told extends Folder {
  readonly name: string;
  readonly isMissing: boolean;
}

export class Folders {
  /** The last one that somebody opened comes first. */
  #all: ReadonlyMap<string, string>;
  /** Those that somebody chose in the app, by an ID that nobody can guess. */
  readonly #chosen = new Map<string, string>();

  constructor(all: readonly Folder[]) {
    this.#all = new Map(all.map(({ id, folder }) => [id, folder]));
  }

  /** Takes one in that somebody opens while others are open already, and remembers it as the last one. Gives its ID. */
  remember(home: string, folder: string): string {
    const known = know(home, folder);
    this.#all = new Map([[known.id, known.folder], ...this.#all]);
    return known.id;
  }

  choose({ id, folder }: Folder): void {
    this.#chosen.set(id, folder);
  }

  chosen(id: string): string | undefined {
    return this.#chosen.get(id);
  }

  get ids(): string[] {
    return [...this.#all.keys()];
  }

  of(id: string): string {
    const folder = this.#all.get(id);
    if (folder === undefined) throw new Refused(`Unknown project ${id}. Use ${this.ids.join(' or ')}`);
    return folder;
  }

  all(): Told[] {
    return Array.from(this.#all, ([id, folder]) => ({
      id,
      folder,
      name: nameIn(folder) ?? id,
      isMissing: !isProject(folder),
    }));
  }

  whyOther = (id: string): string | undefined => whyOtherIn(this.of(id));

  /** Somebody can move or delete one while glop runs. */
  refuseMissing(id: string): void {
    const folder = this.of(id);
    if (!isProject(folder)) throw new Refused(`${folder} no longer contains a glop project`);
  }
}
