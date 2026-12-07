/**
 * Recharts charts for the dashboard page. Every chart shows ONE series, so it
 * uses one mark color, no legend box (the card title names it), thin marks,
 * hairline axes and a hover/keyboard tooltip. Every value is also available
 * without hovering, through the card's "Show as table" view.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    Bar,
    BarChart,
    CartesianGrid,
    LabelList,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
    usePlotArea
} from "recharts";

import { formatDay } from "../utils/format";

// Chart colors. SVG attributes cannot read CSS variables, so the values are
// repeated here. MARK is indigo, from the app's accent family; the accent
// itself (#3730a3) is too dark for data marks and fails the lightness band of
// the palette check, while #4f46e5 passes every check on the white card.
const MARK = "#4f46e5";
const TEXT = "#252b42";    // --text
const MUTED = "#6b7280";   // --muted: axis labels
const GRID = "#eceef2";    // hairline, one step off the white card
const AXIS = "#d1d5db";    // baseline
const HOVER_FILL = "#eef2ff"; // --accent-soft: band behind a hovered bar

const TICK = { fill: MUTED, fontSize: 12 };

/** Charts animate only when the user has not asked for reduced motion. */
function useAnimate() {
    const query = "(prefers-reduced-motion: reduce)";
    const [animate, setAnimate] = useState(() => !window.matchMedia?.(query).matches);

    useEffect(() => {
        const media = window.matchMedia?.(query);
        if (!media) return undefined;
        const onChange = () => setAnimate(!media.matches);
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    return animate;
}

const plural = (n, [one, many]) => `${n} ${n === 1 ? one : many}`;

/** Tooltip for a per-day chart: the value leads, the date follows. */
function DayTooltip({ active, payload, label, units }) {
    if (!active || !payload?.length) return null;

    return (
        <div className="chart-tooltip">
            <strong>{plural(payload[0].value, units)}</strong>
            <div className="meta">{formatDay(label, { withYear: true })}</div>
        </div>
    );
}

/**
 * Counts per day: kind "line" (comments, likes) or "bar" (posts).
 * `series` is [{ date: "YYYY-MM-DD", count }], one entry per day.
 * `units` is the singular/plural noun, e.g. ["like", "likes"].
 */
export function DailyChart({ series, kind, units, title }) {
    const animate = useAnimate();
    const Chart = kind === "line" ? LineChart : BarChart;

    return (
        <ResponsiveContainer width="100%" height={220}>
            <Chart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} title={title}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis
                    dataKey="date"
                    tickFormatter={(d) => formatDay(d)}
                    tick={TICK}
                    tickLine={false}
                    axisLine={{ stroke: AXIS }}
                    interval="preserveStartEnd"
                    minTickGap={20}
                />
                <YAxis allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} width={32} />
                <Tooltip
                    content={<DayTooltip units={units} />}
                    cursor={kind === "line" ? { stroke: AXIS, strokeWidth: 1 } : { fill: HOVER_FILL }}
                />
                {kind === "line" ? (
                    <Line
                        type="linear"
                        dataKey="count"
                        stroke={MARK}
                        strokeWidth={2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        // Visible points for 7 days; for 30 the line alone reads better.
                        dot={series.length <= 7 ? { r: 4, fill: MARK, stroke: "#ffffff", strokeWidth: 2 } : false}
                        activeDot={{ r: 5, fill: MARK, stroke: "#ffffff", strokeWidth: 2 }}
                        isAnimationActive={animate}
                    />
                ) : (
                    <Bar dataKey="count" fill={MARK} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={animate} />
                )}
            </Chart>
        </ResponsiveContainer>
    );
}

function CategoryTooltip({ active, payload }) {
    if (!active || !payload?.length) return null;
    const row = payload[0].payload;

    return (
        <div className="chart-tooltip">
            <strong>{plural(row.count, ["post", "posts"])}</strong>
            <div className="meta">{row.name}</div>
        </div>
    );
}

/** Posts per category, all 10 categories (zeros included), as horizontal bars with the value at the tip. */
export function CategoryChart({ rows, title }) {
    const animate = useAnimate();

    return (
        <ResponsiveContainer width="100%" height={rows.length * 30 + 16}>
            <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 32, bottom: 4, left: 0 }} title={title}>
                <XAxis type="number" hide allowDecimals={false} domain={[0, "dataMax"]} />
                <YAxis
                    type="category"
                    dataKey="name"
                    width={118}
                    tick={{ ...TICK, fill: TEXT }}
                    tickLine={false}
                    axisLine={{ stroke: AXIS }}
                />
                <Tooltip content={<CategoryTooltip />} cursor={{ fill: HOVER_FILL }} />
                <Bar dataKey="count" fill={MARK} barSize={16} radius={[0, 4, 4, 0]} isAnimationActive={animate}>
                    <LabelList dataKey="count" position="right" fill={TEXT} fontSize={12} />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
}

/**
 * The line above each top-post bar: the title (a link, cut with an ellipsis
 * when too long) on the left, likes and comments on the right. Rendered as
 * HTML in a foreignObject spanning the plot width, so long titles never
 * overflow or get clipped mid-character, on any screen width.
 */
function TopPostLabel({ y, value, posts }) {
    const plot = usePlotArea();
    const post = posts.find((p) => p.postId === value);
    if (!plot || !post || y === undefined) return null;

    return (
        <foreignObject x={plot.x} y={y - 24} width={plot.width} height={22}>
            <div className="top-post-label">
                <Link to={`/posts/${post.postId}`} className="top-post-title" title={post.title}>{post.title}</Link>
                <span className="top-post-counts">
                    {plural(post.likeCount, ["like", "likes"])} · {plural(post.commentCount, ["comment", "comments"])}
                </span>
            </div>
        </foreignObject>
    );
}

function TopPostTooltip({ active, payload }) {
    if (!active || !payload?.length) return null;
    const post = payload[0].payload;

    return (
        <div className="chart-tooltip chart-tooltip-wide">
            <strong>{plural(post.likeCount, ["like", "likes"])}</strong>
            {" · "}{plural(post.commentCount, ["comment", "comments"])}
            <div className="meta">{post.title}</div>
        </div>
    );
}

/** Top posts: one horizontal bar per post, length = likes; comment counts in the label and tooltip. */
export function TopPostsChart({ posts, title }) {
    const animate = useAnimate();
    const maxLikes = Math.max(1, ...posts.map((p) => p.likeCount));

    return (
        <ResponsiveContainer width="100%" height={posts.length * 56 + 8}>
            <BarChart data={posts} layout="vertical" margin={{ top: 4, right: 4, bottom: 4, left: 4 }} title={title}>
                <XAxis type="number" hide domain={[0, maxLikes]} />
                <YAxis type="category" dataKey="postId" hide />
                <Tooltip content={<TopPostTooltip />} cursor={{ fill: HOVER_FILL }} />
                <Bar
                    dataKey="likeCount"
                    fill={MARK}
                    barSize={14}
                    radius={[0, 4, 4, 0]}
                    // A post with comments but no likes still shows a sliver at the baseline.
                    minPointSize={2}
                    isAnimationActive={animate}
                >
                    <LabelList dataKey="postId" content={<TopPostLabel posts={posts} />} />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
}
