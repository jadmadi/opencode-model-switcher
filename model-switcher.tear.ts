// Repeated /free commands cycle through the free models; concurrent cycles
// must not collapse two advances into one.
import { mock } from "bun:test";
import { assert, choice, host, test } from "@anomaly/tear/mbt";

mock.module("@opencode/plugin", () => ({
  Plugin: { define: <T>(value: T): T => value },
}));
const plugin = (await import("./model-switcher.ts")).default;

process.env.MODEL_SWITCHER_CONFIG = "/tmp/tear-model-switcher-missing.json";

type Act = { op: "free" } | { op: "list" } | { op: "use"; n: number };
type Reply = { ok: boolean; message?: string };
interface Snap { current: string }
interface State { index: number }

const catalog = ["m1", "m2", "m3"].map((id, index) => ({
  providerID: "opencode",
  id,
  name: id,
  cost: [{ input: 0, output: 0 }],
  limit: { context: 100000 },
  capabilities: { tools: true, input: ["text"] },
  time: { released: 1000 },
  enabled: true,
  variants: [],
}));

const switcherHost = host<
  { store: Map<string, unknown>; commands: any[]; current: { providerID: string; id: string } },
  Act,
  Reply,
  Snap
>({
  async open() {
    const store = new Map<string, unknown>();
    const commands: any[] = [];
    const current = { providerID: "opencode", id: "m1" };
    const ctx: any = {
      storage: {
        get: async (key: string) => {
          await Promise.resolve();
          return store.get(key);
        },
        set: async (key: string, value: unknown) => {
          await Promise.resolve();
          store.set(key, structuredClone(value));
        },
      },
      model: {
        list: async () => {
          await Promise.resolve();
          return { location: {}, data: catalog };
        },
      },
      agent: { list: async () => ({ data: [] }) },
      session: {
        get: async () => ({ model: { ...current } }),
        switchModel: async ({ model }: any) => {
          await Promise.resolve();
          current.providerID = model.providerID;
          current.id = model.id;
        },
        switchAgent: async () => {},
        context: async () => [],
        prompt: async () => {},
      },
      command: { transform: (cb: any) => cb({ add: (definition: any) => commands.push(definition) }) },
      event: { subscribe: () => ({ [Symbol.asyncIterator]: async function* () {} }) },
    };
    await (plugin as any).setup(ctx);
    return { store, commands, current };
  },
  async act(app, action) {
    const name = action.op === "list" || action.op === "use" ? "free" : "free";
    const command = app.commands.find((entry) => entry.name === name);
    const text = action.op === "list" ? "list" : action.op === "use" ? `use ${action.n}` : "";
    try {
      await command.execute({ sessionID: "ses_1", prompt: { text }, delivery: "steer" });
      return { ok: true };
    } catch (error) {
      return { ok: false, message: String(error) };
    }
  },
  observe(app) {
    return { current: `${app.current.providerID}/${app.current.id}` };
  },
});

export default test<Act, State, { switcher: typeof switcherHost }>({
  id: "model-switcher-cycle",
  description: "free cycle advances once per command",
  maxSteps: 8,
  concurrency: 2,
  hosts: { switcher: switcherHost },
  state: () => ({ index: 0 }),
  choices() {
    return [choice<Act>({ op: "free" }, 3)];
  },
  act(w, a) {
    w.hosts.switcher.send(a);
  },
  reply(w, sent, reply) {
    const r = reply as Reply;
    assert(r.ok, "free-ok", r.message ?? "");
    w.state.index = (w.state.index + 1) % 3;
  },
  check(w) {
    const expected = `opencode/m${w.state.index + 1}`;
    assert(w.snapshots.switcher.current === expected, "cycle-index", `expected ${expected}, got ${w.snapshots.switcher.current}`);
  },
});
