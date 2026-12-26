/** The projects on this computer, each open from the first question on. */
import type { Finds } from '#backend/cache/from.ts';
import type { Now } from '#backend/cache/now.ts';
import { Project } from '#backend/cache/project.ts';
import { Due } from './due.ts';
import { type Folder, Folders } from './folders.ts';
import { Looks, type Work } from './looks.ts';
import { Measures } from './measures.ts';
import { besideGit, isBusy, onceRead, oneAtATime, patiently, StillReading } from './patience.ts';
import { refusalIn, Refused } from './refusal.ts';
import { Uses } from './uses.ts';

/** A project that nobody could look at the last time. */
interface Failed {
  readonly error: Error;
  readonly due: number;
}
type State = 'ready' | 'reading' | 'missing';

/** After a look that failed, it rests at least this long. */
const REST = 2000;
/** How much longer it rests after it couldn't look at all. */
const CALMER = 10;
const SAVED = 'Your change was saved (do not repeat it), but the updated view could not be loaded right now';

/** Whether an extension is another one now. When nobody can tell, a look says why. */
function isOther(project: Project): boolean {
  try {
    return project.isOtherInstalled();
  } catch {
    return true;
  }
}

export class Here {
  readonly #folders: Folders;
  readonly #finds: Finds;
  readonly #open = new Map<string, Project>();
  readonly #due = new Map<string, Due>();
  readonly #failed = new Map<string, Failed>();
  readonly #inLine = oneAtATime();
  /** The looks that are going on. */
  readonly #looks = new Map<string, Promise<string>>();
  /** How much of each project is read, while that is the first time. */
  readonly #read = new Map<string, number>();
  readonly #seen: Looks;
  readonly #measures = new Measures();
  readonly #uses = new Uses((id) => {
    this.#letGo(id);
  });
  /** The folder of whoever uses this computer. */
  readonly home: string;

  /** `looks` says how it looks at the files. */
  constructor(folders: readonly Folder[], finds: Finds, home: string, looks?: ConstructorParameters<typeof Looks>[0]) {
    this.#seen = new Looks(looks);
    this.home = home;
    this.#folders = new Folders(folders);
    this.#finds = finds;
  }

  /** Takes in the project in a folder, which somebody opens while others are open already. Gives its ID. */
  remember(folder: string): string {
    return this.#folders.remember(this.home, folder);
  }

  /** Why some projects of this computer can be missing here. */
  whyLost(): string | undefined {
    return this.#folders.whyLost(this.home);
  }

  /** Lets the page open this folder. It can't name one itself, or it could reach any folder of this computer. */
  choose(folder: Folder): void {
    this.#folders.choose(folder);
  }

  /** The folder with this ID, when somebody chose it. */
  chosen(id: string): string | undefined {
    return this.#folders.chosen(id);
  }

  get ids(): string[] {
    return this.#folders.ids;
  }

  /** Where a project is on this computer. */
  folder(id: string): string {
    return this.#folders.of(id);
  }

  /** Everything on this computer that can draw something on the page, whether or not a project uses it. */
  get drawings(): ReturnType<Finds>['types' | 'views' | 'sections' | 'propertyKinds'][number][] {
    const { types, views, sections, propertyKinds } = this.#finds();
    return [...types, ...views, ...sections, ...propertyKinds];
  }

  /** Those that somebody has asked about. */
  get open(): string[] {
    return [...this.#open.keys()];
  }

  all(): (Folder & { readonly name: string; readonly state: State })[] {
    return this.#folders.all().map(({ id, folder, name, isMissing }) => {
      const state = this.#open.has(id) ? 'ready' : 'reading';
      return { id, folder, name, state: isMissing ? 'missing' : state };
    });
  }

  /** Takes in what changed in the files of a project, once Git is done with them. Only the first look at it is for everybody. */
  look = (id: string): Promise<string> => this.#uses.during(id, () => this.#lookOnce(id));

  #lookOnce(id: string): Promise<string> {
    const folder = this.folder(id);
    const first = this.#open.has(id) ? undefined : this.#looks.get(id);
    if (first) return first;
    const look = this.#lookIfFree(id, folder).finally(() => {
      if (this.#looks.get(id) === look) this.#looks.delete(id);
    });
    this.#looks.set(id, look);
    return look;
  }

  #lookPatiently = (id: string, folder: string): Promise<string> =>
    besideGit(folder, () => patiently(() => this.#takeIn(id, folder)));

  /** One that is open already answers with what it knew when another program keeps it busy. */
  async #lookIfFree(id: string, folder: string): Promise<string> {
    try {
      return await this.#lookPatiently(id, folder);
    } catch (error) {
      const known = this.#open.get(id);
      if (!known || !(error instanceof StillReading)) throw error;
      this.#dueOf(id).put();
      return known.version();
    }
  }

  /** One that can't even be read the first time doesn't stay open. */
  async #takeIn(id: string, folder: string): Promise<string> {
    const due = this.#dueOf(id);
    const began = due.begin();
    const known = this.#open.get(id);
    let project = known;
    try {
      this.#folders.refuseMissing(id);
      this.#refuseOther(id);
      project ??= new Project(id, folder, this.#finds);
      const last = known?.version();
      const version = await this.#seen.aside(project, folder, known ? undefined : (share) => this.#read.set(id, share));
      due.end(began, version !== last);
      this.#open.set(id, project);
      this.#failed.delete(id);
      this.#measures.start(project, version);
      return version;
    } catch (error) {
      if (!known) project?.close();
      const rest = Math.max(REST, (performance.now() - began.at) * CALMER);
      if (!(error instanceof Error) || isBusy(error)) due.put();
      else {
        this.#failed.set(id, { error, due: performance.now() + rest });
        due.quiet(); // its folder can be gone, and another one come back
      }
      throw error;
    } finally {
      this.#read.delete(id);
    }
  }

  /** One that another glop saved is closed as well when it was open, so that nothing is written there any more. */
  #refuseOther(id: string): void {
    const why = this.#folders.whyOther(id);
    if (why === undefined) return;
    this.#letGo(id);
    throw new Refused(why);
  }

  /** How much of it is read, while that is the first time. */
  read = (id: string): number | undefined => this.#read.get(id);

  /** The version there is now. What glop changes shows at once, and what others change after a while. */
  version = (id: string): Promise<string> => this.#uses.during(id, () => this.#versionNow(id));

  #versionNow(id: string): Promise<string> {
    const [project, failed] = [this.#open.get(id), this.#failed.get(id)];
    const due = this.#dueOf(id);
    if (failed && performance.now() < failed.due) return Promise.reject(failed.error);
    due.hear(this.folder(id));
    if (project && !failed && !due.isNow(() => isOther(project))) return Promise.resolve(project.version());
    return this.#looks.get(id) ?? this.look(id);
  }

  /** Answers from what was taken in last. The first question of a program looks at the files, so a command always does. */
  ask<Of>(id: string, question: (now: Now) => Of): Promise<Of> {
    return this.#uses.during(id, async () => {
      if (!this.#open.has(id)) await this.look(id);
      return this.#project(id).ask(question);
    });
  }

  /** Keeps what websites say, by the links that lead there. */
  learn = (id: string, all: Parameters<Project['learn']>[0]): Promise<void> =>
    patiently(() => this.#project(id).learn(all));

  /** Changes a project while nobody else can, and answers once that is taken in. `work` finds everything as it is then. */
  change<Of>(id: string, work: Work<(after: Now) => Of>): Promise<Of> {
    return this.#uses.during(id, () => this.#change(id, work));
  }

  async #change<Of>(id: string, work: Work<(after: Now) => Of>): Promise<Of> {
    const [folder, look] = [this.folder(id), this.look(id)];
    // It gets in line before anything else, so that the last one to come is saved last. Only one that has to read a large
    // file first gets in line again after that, because nobody else waits for it meanwhile
    const saved = await onceRead((fingerprints) =>
      this.#inLine(id, look, () => this.#seen.save(this.#project(id), folder, work, fingerprints)),
    );
    const project = this.#project(id);
    // From here on it is saved, so nothing may do that again
    try {
      const version = await patiently(() => this.#seen.follow(project, folder, saved));
      if (version === undefined) await this.#lookPatiently(id, folder);
      else this.#measures.start(project, version);
      return await patiently(() => project.ask(saved.answer));
    } catch (error) {
      if (error instanceof StillReading) throw new Refused(`${SAVED} because another program is using this project`);
      const why = refusalIn(error);
      if (why !== undefined) throw new Refused(`${SAVED}: ${why}`);
      throw new Refused(`${SAVED}: ${String(error)}`, undefined, { cause: error });
    }
  }

  #project(id: string): Project {
    const project = this.#open.get(id);
    if (!project) throw new Refused(`Project not found: ${id}`);
    return project;
  }

  #dueOf(id: string): Due {
    const due = this.#due.get(id) ?? new Due();
    this.#due.set(id, due);
    return due;
  }

  /** Closes a project that nobody uses. On Windows, nobody could rename or delete its folder before. */
  #letGo(id: string): void {
    this.#due.get(id)?.quiet();
    this.#due.delete(id);
    const project = this.#open.get(id);
    if (!project) return;
    this.#open.delete(id);
    this.#seen.leave(id);
    this.#measures.leave(project);
    project.close();
  }

  close(): void {
    this.#uses.close();
    this.#seen.close();
    this.#measures.close();
    for (const due of this.#due.values()) due.quiet();
    for (const project of this.#open.values()) project.close();
    this.#open.clear();
  }
}
