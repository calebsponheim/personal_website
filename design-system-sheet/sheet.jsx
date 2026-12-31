// The live contact sheet on /projects/design-system/, composed from the real
// components in the shared design system (`@/` is its src/). It isn't part of the
// site build: run build.mjs after editing it. All data here is made up.
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Alert } from "@/components/display/alert";
import { Ambient } from "@/components/display/ambient";
import { Badge } from "@/components/display/badge";
import { BarChart } from "@/components/display/bar-chart";
import { BlockCursor } from "@/components/display/block-cursor";
import { CometRule } from "@/components/display/comet-rule";
import { DayStrip } from "@/components/display/day-strip";
import { FocusFrame } from "@/components/display/focus-frame";
import { Icon, iconNames } from "@/components/display/icon";
import { Key } from "@/components/display/key";
import { List, ListItem } from "@/components/display/list-item";
import { Meter } from "@/components/display/meter";
import { Progress } from "@/components/display/progress";
import { Readout } from "@/components/display/readout";
import { SignalBars } from "@/components/display/signal-bars";
import { Sparkline } from "@/components/display/sparkline";
import { Spinner } from "@/components/display/spinner";
import { Stat, StatGroup } from "@/components/display/stat";
import { TypingDots } from "@/components/display/typing-dots";
import { Visual } from "@/components/display/visual";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TextField } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import "sheet-styles.css"; // written by build.mjs, which also defines TOKENS

const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const TEXTURES = ["flow", "contours", "stars", "mosaic", "meter"];
const SOURCES = ["North", "East", "South", "West"].map((label) => ({ key: label, label }));
const CARD = "w-full h-grid-32";

function Cell({ title, note, className = "", children }) {
    return (
        <section className={`flex min-w-0 flex-col gap-5 overflow-hidden bg-surface p-5 ${className}`}>
            <header className="flex items-baseline justify-between gap-4 text-sm">
                <h3 className="text-fg">{title}</h3>
                {note && <p className="text-right text-xs text-fg-muted">{note}</p>}
            </header>
            {children}
        </section>
    );
}

function Band({ title, children }) {
    return (
        <div className="bg-surface px-5 py-4">
            <h2 className="text-lg"><Key size="md">{title}</Key> {children && <span className="text-sm text-fg-muted">{children}</span>}</h2>
        </div>
    );
}

/** One texture engine; every control changes how it draws. */
function Display() {
    const [kind, setKind] = useState("flow");
    const [speed, setSpeed] = useState(1);
    const [density, setDensity] = useState(1);
    const [seed, setSeed] = useState(7);
    const [moving, setMoving] = useState(true);
    return (
        <>
            <div className="relative h-grid-64 bg-surface md:h-grid-128">
                <Ambient key={kind} kind={kind} fill frameRate={60} speed={speed} density={density} seed={seed} motion="continuous" paused={!moving} emerge={kind === "flow"} />
            </div>
            <div className="grid grid-cols-1 items-start gap-6 bg-surface p-5 md:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-2 md:col-span-2 lg:col-span-4">
                    <ToggleGroup aria-label="Texture" className="flex-wrap" value={[kind]} onValueChange={([next]) => next && setKind(next)}>
                        {TEXTURES.map((name) => <Toggle key={name} value={name} className="capitalize">{name}</Toggle>)}
                    </ToggleGroup>
                </div>
                <Slider label="Speed" min={0.25} max={3} step={0.25} value={speed} onValueChange={setSpeed} />
                <Slider label="Density" min={0.25} max={2} step={0.25} value={density} onValueChange={setDensity} />
                <NumberField label="Seed" min={0} max={99} value={seed} onValueChange={(value) => setSeed(value ?? 0)} />
                <Switch label="Motion" checked={moving} onCheckedChange={setMoving} />
            </div>
        </>
    );
}

const events = (now, level) => seq(6 + Math.round(level * 0.6), (i) => ({
    key: `e${i}`, at: now - ((i * 7919) % 60_000), source: SOURCES[(i * 3 + (i % 5)) % 4].key,
    u: (i * 0.37) % 1, v: (i * 0.61) % 1, weight: 1 + (i % 3),
}));

/** One slider moves every reading, so each visual shows the same number its own way. */
function Instruments({ now }) {
    const [level, setLevel] = useState(62);
    const [live, setLive] = useState(true);
    const data = useMemo(() => {
        const k = level / 100;
        const wave = (i) => Math.max(2, Math.min(100, Math.round(level + 34 * k * Math.sin(i / 2.4) * Math.cos(i / 7))));
        return {
            bars: { shape: "values", values: seq(32, wave), min: 0, max: 100 },
            gauge: { shape: "value", value: level, min: 0, max: 100, target: 80 },
            field: { shape: "field", cols: 16, rows: 8, values: seq(128, (i) => {
                const x = i % 16, y = Math.floor(i / 16);
                return Math.round(12 * k * (Math.exp(-((x - 11) ** 2 + (y - 3) ** 2) / 14) + 0.8 * Math.exp(-((x - 3) ** 2 + (y - 5) ** 2) / 8)) * 10) / 10;
            }) },
            wind: { shape: "field", cols: 8, rows: 4, vectors: seq(32, (i) => [Math.cos(i / 6 + k * 4) * (0.4 + k), Math.sin(i / 5 + k * 3) * (0.4 + k)]) },
            events: { shape: "events", events: events(now, level), sources: SOURCES },
            traffic: { shape: "events", events: seq(20 + level * 2, (i) => ({ key: `t${i}`, at: now - ((i * i * 389) % 84_000) })) },
            ratio: { shape: "count", done: Math.round(k * 24), total: 24 },
            backlog: { shape: "count", done: level, total: 100 },
            items: { shape: "items", items: seq(48, (i) => ({ key: `m${i}`, state: i / 48 < k * 0.85 ? "done" : i / 48 < k ? "active" : i === 47 ? "failed" : "idle" })) },
            stages: { shape: "items", stages: ["Draft", "Edit", "Review", "Ship"], items: seq(16, (i) => {
                const stage = Math.min(3, Math.floor(k * 4 * ((i % 7) / 7 + 0.4)));
                return { key: `s${i}`, stage, state: stage === 3 ? "done" : i % 4 === 0 ? "active" : "idle" };
            }) },
            week: ["M", "T", "W", "T", "F", "S", "S"].map((label, i) => ({ key: `d${i}`, label, name: `Day ${i + 1}`, value: Math.round(wave(i * 3) / 5) })),
            trend: seq(16, (i) => wave(i + 5)),
        };
    }, [level, now]);
    const shared = { frameRate: 60, observedAt: now, plotClassName: CARD };
    return (
        <>
            <div className="grid items-center gap-6 bg-surface p-5 md:grid-cols-3">
                <Slider label="Level" value={level} onValueChange={setLevel} />
                <Switch label="Live" checked={live} onCheckedChange={setLive} />
                <div className="flex flex-wrap items-center gap-3">
                    <Readout size="lg" label="Level">{level}</Readout>
                    <Sparkline values={data.trend} min={0} max={100} />
                </div>
            </div>
            <div className="grid gap-px bg-border md:grid-cols-2 lg:grid-cols-3">
                <Cell title="LevelMeter"><Visual visual="LevelMeter" caption="Channels" data={data.bars} {...shared} /></Cell>
                <Cell title="Rain"><Visual visual="Rain" caption="By source" data={data.events} live={live} {...shared} /></Cell>
                <Cell title="Contours"><Visual visual="Contours" caption="Pressure" data={data.field} {...shared} /></Cell>
                <Cell title="FlowMap"><Visual visual="FlowMap" caption="Wind" data={data.wind} {...shared} /></Cell>
                <Cell title="Pings"><Visual visual="Pings" caption="Contacts" data={data.events} live={live} {...shared} /></Cell>
                <Cell title="Mosaic"><Visual visual="Mosaic" caption="Jobs" data={data.items} {...shared} /></Cell>
                <Cell title="Stages"><Visual visual="Stages" caption="Pipeline" data={data.stages} {...shared} /></Cell>
                <Cell title="Throughput"><Visual visual="Throughput" caption="Per second" data={data.traffic} live={live} {...shared} /></Cell>
                <Cell title="Backlog"><Visual visual="Backlog" caption="Cleared" data={data.backlog} {...shared} /></Cell>
                <Cell title="BarChart"><BarChart data={data.week} caption="This week" unit="logged" categoryLabel="Day" valueLabel="Logged" /></Cell>
                <Cell title="RatioGrid"><Visual visual="RatioGrid" caption="Checks" data={data.ratio} {...shared} /></Cell>
                <Cell title="DitherGauge and Meter">
                    <Visual visual="DitherGauge" caption="Tank" data={data.gauge} live={live} frameRate={60} observedAt={now} plotClassName="w-full h-grid-12" />
                    <Meter label="Tank" value={level} />
                </Cell>
            </div>
        </>
    );
}

const INKS = [
    ["text.accent", "bg-accent", "Full ink"],
    ["text.primary", "bg-fg", "Body"],
    ["text.muted", "bg-fg-muted", "Muted"],
    ["chart.grid", "bg-chart-grid", "Faint"],
    ["surface.default", "bg-surface", "Ground"],
];
const hex = (token, mode) => TOKENS.colors[`color.${token}`][mode];

function Palette({ mode, title }) {
    return (
        <div data-theme={mode} className="bg-surface text-fg">
            <Cell title={title} note={mode === "light" ? "Light mode" : "Dark mode"}>
                <ul className="grid grid-cols-5 border border-border-strong">
                    {INKS.map(([token, fill]) => <li key={token} className={`h-20 ${fill}`} />)}
                </ul>
                <ul className="grid grid-cols-5 gap-2 text-xs">
                    {INKS.map(([token, , label]) => (
                        <li key={token} className="min-w-0"><span className="block">{label}</span><span className="block break-all text-fg-muted">{hex(token, mode)}</span></li>
                    ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3">
                    <Button variant="primary" size="sm">Primary</Button>
                    <Button variant="secondary" size="sm">Secondary</Button>
                    <Badge tone="danger">Danger</Badge>
                    <Key>Key</Key>
                </div>
            </Cell>
        </div>
    );
}

const at = (h, m = 0) => h * 60 + m;
const DAY = [
    { key: "a", start: at(9), end: at(9, 30), label: "Stand-up" },
    { key: "b", start: at(10), end: at(11, 30), label: "Focus" },
    { key: "c", start: at(12), end: at(13), label: "Lunch" },
    { key: "d", start: at(14), end: at(16), label: "Workshop" },
    { key: "e", start: at(15), end: at(16, 30), label: "Office hours" },
];

function Foundations() {
    const sizes = ["text-3xl", "text-2xl", "text-xl", "text-lg", "text-base", "text-xs"];
    return (
        <>
            <div className="grid gap-px bg-border md:grid-cols-2">
                <Palette mode="light" title="E-ink" />
                <Palette mode="dark" title="Amber EL" />
                <Cell title="Departure Mono" note="Interface">
                    <ul className="flex flex-col gap-3">
                        {sizes.map((size) => (
                            <li key={size} className="flex items-baseline justify-between gap-4">
                                <span className={`${size} leading-tight`}>Aa 0123</span>
                                <span className="text-xs text-fg-muted">{size.slice(5)}</span>
                            </li>
                        ))}
                    </ul>
                </Cell>
                <Cell title="Editorial faces" note="Public pages">
                    <ul className="flex flex-col gap-5">
                        {[["Instrument Serif", "Headings"], ["Newsreader", "Long reads"], ["Geist Pixel", "Summaries"]].map(([face, use]) => (
                            <li key={face} className="flex items-baseline justify-between gap-4">
                                <span className="text-3xl leading-tight" style={{ fontFamily: `"${face}"` }}>{face}</span>
                                <span className="shrink-0 text-xs text-fg-muted">{use}</span>
                            </li>
                        ))}
                    </ul>
                </Cell>
            </div>
            <Cell title="Icons" note={`${iconNames.length} glyphs on an 11 × 11 grid`}>
                <ul className="flex flex-wrap gap-4" aria-hidden="true">
                    {iconNames.map((name) => <li key={name}><Icon name={name} size="lg" /></li>)}
                </ul>
            </Cell>
        </>
    );
}

function Components() {
    return (
        <div className="grid gap-px bg-border md:grid-cols-2 lg:grid-cols-3">
            <Cell title="Buttons">
                <div className="flex flex-wrap gap-3">
                    <Button variant="primary">Primary</Button>
                    <Button variant="secondary">Secondary</Button>
                    <Button variant="ghost">Ghost</Button>
                    <Button variant="danger">Delete</Button>
                    <Button variant="secondary" disabled>Disabled</Button>
                </div>
                <ToggleGroup aria-label="Alignment" defaultValue={["day"]}>
                    {["Day", "Week", "Month"].map((label) => <Toggle key={label} value={label.toLowerCase()}>{label}</Toggle>)}
                </ToggleGroup>
            </Cell>
            <Cell title="Choices">
                <div className="flex flex-col gap-1">
                    <Checkbox label="Warm-up" defaultChecked />
                    <Checkbox label="Cool-down" />
                    <Switch label="Reminders" defaultChecked />
                </div>
                <RadioGroup label="Units" defaultValue="mi" orientation="horizontal">
                    <Radio value="mi" label="Miles" />
                    <Radio value="km" label="Kilometers" />
                </RadioGroup>
            </Cell>
            <Cell title="Fields">
                <TextField label="Title" placeholder="Untitled" autoComplete="off" />
                <TextField label="Email" defaultValue="ada@" error="Enter a complete email address." autoComplete="off" />
            </Cell>
            <Cell title="Tabs and lists">
                <Tabs defaultValue="today">
                    <TabsList aria-label="Tasks">
                        <TabsTab value="today">Today</TabsTab>
                        <TabsTab value="done">Done</TabsTab>
                    </TabsList>
                    <TabsPanel value="today">
                        <List>
                            <ListItem title="Finish the slides" description="Due today" leading={<Icon name="calendar" />} />
                            <ListItem title="Reply to organizers" description="Waiting" leading={<Icon name="mail" />} />
                        </List>
                    </TabsPanel>
                    <TabsPanel value="done"><List><ListItem done title="Send the invoice" leading={<Icon name="check" />} /></List></TabsPanel>
                </Tabs>
            </Cell>
            <Cell title="Progress">
                <Progress label="Solid" value={60} size="lg" />
                <Progress label="Still filling" value={70} size="lg" fill="hatched" animated />
                <Progress label="Almost full" value={95} size="lg" tone="danger" />
            </Cell>
            <Cell title="Waiting">
                <ul className="flex flex-col gap-4 text-sm">
                    <li className="flex items-center gap-3"><Spinner size="sm" label="Loading" /> Loading</li>
                    <li className="flex items-center gap-3"><TypingDots size="sm" /> Someone is writing</li>
                    <li className="flex items-center gap-3"><SignalBars size="sm" label="Reconnecting" /> Reconnecting</li>
                    <li className="flex items-center gap-1">Text is streaming in<BlockCursor /></li>
                </ul>
                <CometRule label="Syncing" />
            </Cell>
            <Cell title="Status" note="Words and shape, never hue">
                <div className="flex flex-wrap gap-2">
                    {["neutral", "accent", "success", "warning", "danger", "info"].map((tone) => <Badge key={tone} tone={tone} className="capitalize">{tone}</Badge>)}
                </div>
                <Alert tone="danger" title="Sync is failing">Retrying in 30 seconds.</Alert>
            </Cell>
            <Cell title="Figures">
                <StatGroup columns={2}>
                    <Stat label="Done" value="14" detail="Up from 9" />
                    <Stat label="Overdue" value="2" tone="danger" detail="Oldest: 3 days" />
                </StatGroup>
                <div className="flex flex-wrap items-center gap-3">
                    <Readout label="Rest">2:52</Readout>
                    <FocusFrame><span className="text-sm">Up next</span></FocusFrame>
                </div>
            </Cell>
            <Cell title="Identicons">
                <div className="flex flex-wrap gap-4">
                    {["ada", "grace", "lemon", "agent-7"].map((seed) => (
                        <Visual key={seed} visual="Identicon" caption={seed} data={{ shape: "seed", seed }} layout="compact" plotClassName="w-grid-12 h-grid-12" />
                    ))}
                </div>
            </Cell>
            <Cell title="DayStrip" className="md:col-span-2 lg:col-span-3">
                <DayStrip events={DAY} now={at(10, 41)} caption="Five made-up events from 9:00 AM to 4:30 PM." />
            </Cell>
        </div>
    );
}

function Sheet({ now }) {
    const [theme, setTheme] = useState([]);
    return (
        <div data-theme={theme[0]} className="flex flex-col gap-px bg-border text-fg">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface px-5 py-3">
                <p className="text-sm text-fg-muted">Live components, made-up data</p>
                {/* Pressing the active one releases it, and the sheet follows the page again. */}
                <ToggleGroup aria-label="Preview the sheet as" value={theme} onValueChange={setTheme}>
                    <Toggle value="light">E-ink</Toggle>
                    <Toggle value="dark">Amber</Toggle>
                </ToggleGroup>
            </div>
            <Display key={theme[0] ?? "page"} />
            <Band title="Instruments">One reading, twelve ways</Band>
            <Instruments now={now} />
            <Band title="Foundations">{TOKENS.count} tokens, {TOKENS.contrast} contrast checks</Band>
            <Foundations />
            <Band title="Components" />
            <Components />
        </div>
    );
}

export function mount(container, now = Date.now()) {
    createRoot(container).render(<Sheet now={now} />);
}
