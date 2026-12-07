import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { dashboardApi } from "../api";
import { getErrorMessage } from "../api/client";
import { CategoryChart, DailyChart, TopPostsChart } from "../components/DashboardCharts";
import { EmptyState, ErrorMessage, Loader } from "../components/Feedback";
import { formatDay, formatDayRange } from "../utils/format";

const PERIODS = [
    { value: 7, label: "Last 7 days" },
    { value: 30, label: "Last 30 days" }
];

const sum = (series) => series.reduce((total, d) => total + d.count, 0);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The signed-in user's dashboard: activity on their own posts over the last
 * 7 or 30 days (GET /api/dashboard, see docs/DASHBOARD_API.md).
 *
 * The period lives in the URL (?period=30), so reloads and the back button
 * keep it. While a new period loads, the previous charts stay on screen,
 * dimmed, instead of flashing a loader.
 */
export default function DashboardPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const period = searchParams.get("period") === "30" ? 30 : 7;
    const [reloadKey, setReloadKey] = useState(0);
    const requestKey = `${period}:${reloadKey}`;

    const [shown, setShown] = useState(null);     // { key, data }: the last successful response
    const [failure, setFailure] = useState(null); // { key, message }

    useEffect(() => {
        let cancelled = false; // ignore responses for a period the user has already left

        dashboardApi.get(period)
            .then((data) => {
                if (cancelled) return;
                setShown({ key: requestKey, data });
                setFailure(null);
            })
            .catch((err) => {
                if (!cancelled) setFailure({ key: requestKey, message: getErrorMessage(err, "Could not load your dashboard.") });
            });

        return () => { cancelled = true; };
    }, [period, requestKey]);

    const error = failure?.key === requestKey ? failure.message : "";
    const loading = !error && shown?.key !== requestKey;

    function choosePeriod(value) {
        setSearchParams(value === 7 ? {} : { period: String(value) });
    }

    return (
        <div className="page dashboard">
            <div className="dashboard-header">
                <div>
                    <h1>Dashboard</h1>
                    <p className="meta">Activity on your posts</p>
                </div>
                <div className="period-select" role="group" aria-label="Time period">
                    {PERIODS.map((p) => (
                        <button
                            key={p.value}
                            type="button"
                            aria-pressed={period === p.value}
                            onClick={() => choosePeriod(p.value)}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            <ErrorMessage message={error} onRetry={() => setReloadKey((k) => k + 1)} />

            {!shown && loading && <Loader text="Loading your dashboard…" />}

            {/* Keyed by period: Recharts 3 can leave a chart blank when its data
                is swapped for a different-length series in place, so each period
                gets fresh chart instances. The old ones stay (dimmed) until then. */}
            {shown && (
                <DashboardBody
                    key={shown.data.period}
                    data={shown.data}
                    stale={loading || shown.key !== requestKey}
                />
            )}
        </div>
    );
}

function DashboardBody({ data, stale }) {
    const { isEmpty } = data;
    const days = `the last ${data.period} days`;
    const totalPosts = sum(data.postsOverTime);

    return (
        <div className={`dashboard-body${stale ? " is-stale" : ""}`} aria-busy={stale}>
            <p className="dashboard-note">
                {formatDayRange(data.startDate, data.endDate)}. Dates are calendar days in {data.timezone} time.
            </p>

            {isEmpty.overall ? (
                <div className="card">
                    <EmptyState>
                        No posts, comments or likes on your posts in {days}. <Link to="/">Write a post</Link> to see your activity here.
                    </EmptyState>
                </div>
            ) : (
                <div className="dashboard-grid">
                    <ChartCard
                        title="Comments over time"
                        summary={`${plural(sum(data.commentsOverTime), "comment", "comments")} received in ${days}, replies included`}
                        empty={isEmpty.commentsOverTime}
                        emptyText={`No comments on your posts in ${days}.`}
                        table={<DailyTable series={data.commentsOverTime} heading="Comments" />}
                    >
                        <DailyChart series={data.commentsOverTime} kind="line" units={["comment", "comments"]} title="Comments per day" />
                    </ChartCard>

                    <ChartCard
                        title="Likes over time"
                        summary={`${plural(sum(data.likesOverTime), "like", "likes")} received in ${days}`}
                        empty={isEmpty.likesOverTime}
                        emptyText={`No likes on your posts in ${days}.`}
                        table={<DailyTable series={data.likesOverTime} heading="Likes" />}
                    >
                        <DailyChart series={data.likesOverTime} kind="line" units={["like", "likes"]} title="Likes per day" />
                    </ChartCard>

                    <ChartCard
                        title="Posts over time"
                        summary={`${plural(totalPosts, "post", "posts")} written in ${days}`}
                        empty={isEmpty.postsOverTime}
                        emptyText={`You haven't written any posts in ${days}.`}
                        table={<DailyTable series={data.postsOverTime} heading="Posts" />}
                    >
                        <DailyChart series={data.postsOverTime} kind="bar" units={["post", "posts"]} title="Posts per day" />
                    </ChartCard>

                    <ChartCard
                        title="Posts by category"
                        summary={`Your ${plural(totalPosts, "post", "posts")} from ${days}, by category`}
                        empty={isEmpty.postsByCategory}
                        emptyText={`No posts in ${days}, so there are no categories to show.`}
                        table={<CategoryTable rows={data.postsByCategory} />}
                    >
                        <CategoryChart rows={data.postsByCategory} title="Posts per category" />
                    </ChartCard>

                    <ChartCard
                        wide
                        title="Top posts"
                        summary={`Your posts with the most likes in ${days} (comments break ties). Counts are for this period only.`}
                        empty={isEmpty.topPosts}
                        emptyText={`None of your posts received likes or comments in ${days}.`}
                        table={<TopPostsTable posts={data.topPosts} />}
                    >
                        <TopPostsChart posts={data.topPosts} title="Top posts by likes" />
                    </ChartCard>
                </div>
            )}

            <p className="dashboard-note">
                Counts include your own likes and comments on your posts. Shares are not counted.
            </p>
        </div>
    );
}

/** One graph: title, one-line summary, the chart (or an empty message) and a table view of the same numbers. */
function ChartCard({ title, summary, empty, emptyText, table, wide = false, children }) {
    const headingId = useId();

    return (
        <section className={`card chart-card${wide ? " chart-card-wide" : ""}`} aria-labelledby={headingId}>
            <h2 id={headingId}>{title}</h2>
            <p className="meta">{summary}</p>

            {empty ? (
                <EmptyState>{emptyText}</EmptyState>
            ) : (
                <>
                    <div className="chart-frame">{children}</div>
                    <details className="chart-table">
                        <summary>Show as table</summary>
                        {table}
                    </details>
                </>
            )}
        </section>
    );
}

function DailyTable({ series, heading }) {
    return (
        <table>
            <thead><tr><th scope="col">Date</th><th scope="col" className="num">{heading}</th></tr></thead>
            <tbody>
                {series.map((d) => (
                    <tr key={d.date}><td>{formatDay(d.date, { withYear: true })}</td><td className="num">{d.count}</td></tr>
                ))}
            </tbody>
        </table>
    );
}

function CategoryTable({ rows }) {
    return (
        <table>
            <thead><tr><th scope="col">Category</th><th scope="col" className="num">Posts</th></tr></thead>
            <tbody>
                {rows.map((r) => (
                    <tr key={r.categoryId}><td>{r.name}</td><td className="num">{r.count}</td></tr>
                ))}
            </tbody>
        </table>
    );
}

function TopPostsTable({ posts }) {
    return (
        <table>
            <thead>
                <tr><th scope="col">Post</th><th scope="col" className="num">Likes</th><th scope="col" className="num">Comments</th></tr>
            </thead>
            <tbody>
                {posts.map((p) => (
                    <tr key={p.postId}>
                        <td><Link to={`/posts/${p.postId}`}>{p.title}</Link></td>
                        <td className="num">{p.likeCount}</td>
                        <td className="num">{p.commentCount}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
