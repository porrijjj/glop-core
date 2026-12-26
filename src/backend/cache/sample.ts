/** A small project that somebody changes again and again, for tests. */
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as formats from '#backend/files/formats.ts';
import { newId } from '#backend/files/ids.ts';
import * as places from '#backend/files/places.ts';
import { ANN, addProject, addSample, addUser, fill, newProject, put, type Sample } from '#backend/files/sample.ts';
import { Random } from './random.ts';
import { EXTENSION, STATUSES, statusesWith } from './sample-extension.ts';
import { fileIn, following, judge } from './sample-hand-in.ts';

const MOST = 3;
const WHO = { user: ANN };

export class RandomProject {
  readonly root = newProject();
  readonly #samples: Sample[] = [];
  readonly #random: Random;
  #count = 0;
  /** An event that Git is still writing. */
  #half: { readonly file: string; readonly text: string } | undefined;

  /** The same number makes the same changes, so a mistake comes back. */
  constructor(seed: number) {
    this.#random = new Random(seed);
    addProject(this.root, EXTENSION.id);
    this.#putStatuses('Doing');
    fill(this.root, (all) => {
      addUser(all, 'Ann', ANN);
    });
    this.#add();
  }

  /** Does something that people, agents or programs do. */
  change(): void {
    this.#count += 1;
    this.#random.one([
      this.#add,
      this.#remove,
      this.#move,
      this.#assign,
      this.#comment,
      this.#rename,
      this.#gather,
      this.#handIn,
      this.#handIn,
      this.#handIn,
      this.#work,
      this.#overwrite,
      this.#moveFiles,
      this.#break,
      this.#receive,
      this.#renameStatus,
      this.#hire,
    ])();
  }

  #putStatuses(doing: string): void {
    put(this.root, places.STATUSES, JSON.stringify({ format: formats.statuses.number, ...statusesWith(doing) }));
  }

  #sample = (): Sample => this.#random.one(this.#samples);
  #task(): string {
    const { eggs, milk } = this.#sample();
    return this.#random.one([eggs, milk]).place;
  }

  /** Where the files of a sample are now. */
  #folder({ name }: Sample): string {
    const folder = join(this.root, 'art', name);
    return existsSync(folder) ? folder : `${folder}-moved`;
  }

  readonly #add = (): void => {
    if (this.#samples.length === MOST) return;
    const sample = fill(this.root, (all) => addSample(this.root, all, `lantern-${this.#count}`));
    const steps = [{ stage: 'bake' }, { stage: 'pack' }];
    fill(this.root, (all) => {
      all.edit(formats.asset, places.textOf('assets', sample.lantern.place), (now) => ({ ...now, steps }));
    });
    this.#samples.push(sample);
  };

  /** With glop, or by hand. The files of the asset and the other task stay. */
  readonly #remove = (): void => {
    if (this.#samples.length < 2) return;
    const [sample] = this.#samples.splice(this.#random.below(this.#samples.length), 1);
    if (sample && this.#random.below(2) === 0) {
      const { eggs, lantern } = sample;
      fill(this.root, (all) => {
        all.happened('tasks', eggs.place, { what: 'deleted' });
        all.happened('assets', lantern.place, { what: 'deleted' });
      });
      return;
    }
    for (const one of [sample?.eggs, sample?.lantern]) if (one) rmSync(join(this.root, one.place), { recursive: true });
  };

  readonly #move = (): void => {
    const to = this.#random.one(STATUSES);
    fill(this.root, (all) => all.happened('tasks', this.#task(), { what: 'moved', to }));
  };

  readonly #assign = (): void => {
    const to = this.#random.one([WHO, null, { user: newId() }, { name: 'Di' }]);
    fill(this.root, (all) => all.happened('tasks', this.#task(), { what: 'assigned', to }));
  };

  readonly #comment = (): void => {
    const said = { what: 'commented', who: WHO, text: `Number ${this.#count}` } as const;
    fill(this.root, (all) => {
      all.happened('tasks', this.#task(), said);
      all.happened('assets', this.#sample().lantern.place, said);
    });
  };

  /** Also makes an epic of a task, or a task of an epic that has others. */
  readonly #rename = (): void => {
    const type = this.#random.one(['epic', 'task'] as const);
    const epic = this.#random.one([null, newId(), ...this.#samples.map(({ eggs }) => eggs.id)]);
    const name = `${this.#count % 12} eggs`;
    fill(this.root, (all) => {
      all.edit(formats.task, places.textOf('tasks', this.#samples[0]?.eggs.place ?? ''), (now) => ({
        ...now,
        name,
        type,
        epic,
      }));
    });
  };

  readonly #gather = (): void => {
    const epics = this.#samples.filter(() => this.#random.below(3) === 0).map(({ eggs }) => eggs.id);
    const place = places.textOf('assets', this.#sample().lantern.place);
    fill(this.root, (all) => {
      all.edit(formats.asset, place, (now) => ({ ...now, epics }));
    });
  };

  /** One that doesn't know of the last one comes from another branch. */
  #following(id: string, what: 'handed in' | 'live', step: string) {
    return this.#random.below(5) === 0 ? {} : following(this.root, id, what, step);
  }

  /** Often of something else than what it waits for. */
  readonly #handIn = (): void => {
    const sample = this.#sample();
    const { id, place } = sample.lantern;
    const path = this.#random.one(['base.txt', 'top.txt']);
    const files = [fileIn(this.#folder(sample), path)];
    const step = this.#random.one(['base.bake', 'top.bake', 'pack']);
    const follows = this.#following(id, 'handed in', step);
    fill(this.root, (all) => all.happened('assets', place, { what: 'handed in', who: WHO, step, ...follows, files }));
    judge(this.root, sample.lantern, this.#random);
  };

  readonly #work = (): void => {
    const sample = this.#sample();
    const { id, place } = sample.lantern;
    const files = [{ path: 'idea.txt' }];
    const follows = this.#following(id, 'live', 'pack');
    fill(this.root, (all) =>
      all.happened('assets', place, { what: 'live', who: WHO, step: 'pack', ...follows, files }),
    );
    writeFileSync(join(this.#folder(sample), 'idea.txt'), `Idea ${this.#count}`);
  };

  /** Without telling glop. */
  readonly #overwrite = (): void => {
    const file = join(this.#folder(this.#sample()), this.#random.one(['base.txt', 'top.txt', 'idea.txt']));
    writeFileSync(file, 'more\n'.repeat(this.#count));
  };

  readonly #moveFiles = (): void => {
    const sample = this.#sample();
    const home = join(this.root, 'art', sample.name);
    const now = this.#folder(sample);
    renameSync(now, now === home ? `${home}-moved` : home);
  };

  /** So that nobody can read it, and back again the next time. */
  readonly #break = (): void => {
    const file = join(this.root, places.textOf('tasks', this.#sample().milk.place));
    const text = readFileSync(file, 'utf8');
    writeFileSync(file, text.startsWith('<') ? text.slice(1) : `<${text}`);
  };

  /** Half of a new event, and the rest of it the next time. */
  readonly #receive = (): void => {
    if (this.#half) {
      const { file, text } = this.#half;
      this.#half = undefined;
      if (existsSync(file)) writeFileSync(file, text);
      return;
    }
    const { place } = this.#sample().milk;
    const events = join(this.root, places.eventsOf(place));
    fill(this.root, (all) => all.happened('tasks', place, { what: 'moved', to: 'done' }));
    const file = join(events, readdirSync(events).toSorted().at(-1) ?? '');
    const text = readFileSync(file, 'utf8');
    this.#half = { file, text };
    writeFileSync(file, text.slice(0, text.length / 2));
  };

  readonly #renameStatus = (): void => {
    this.#putStatuses(`Doing ${this.#count}`);
  };

  readonly #hire = (): void => {
    fill(this.root, (all) => {
      addUser(all, `Bo ${this.#count}`);
    });
  };
}
