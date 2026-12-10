import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrainLinksIcon } from "../../icons/BrainLinksIcon";
import { ShareIcon } from "../../icons/Shareicon";

interface AuthLayoutProps {
    title: string;
    subtitle: string;
    children: ReactNode;
    footer: ReactNode;
}

const SearchGlyph = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="size-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
    </svg>
);

const SparkGlyph = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="size-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z" />
    </svg>
);

const ArrowLeftGlyph = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="size-3.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
    </svg>
);

const features = [
    {
        icon: <SearchGlyph />,
        title: "Search by meaning",
        body: "Find a note by what it says, not the exact words you typed.",
    },
    {
        icon: <SparkGlyph />,
        title: "Ask your brain",
        body: "Get answers grounded only in the things you actually saved.",
    },
    {
        icon: <ShareIcon size="md" />,
        title: "Share read-only",
        body: "Send one link to your whole brain — no login needed to read it.",
    },
];

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
    return (
        <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.1fr_0.9fr]">
            <aside className="relative overflow-hidden bg-[#171233] px-6 py-8 text-white sm:px-10 lg:flex lg:flex-col lg:px-14 lg:py-12">
                <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-purple-600/40 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.06]"
                    style={{
                        backgroundImage:
                            "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
                        backgroundSize: "48px 48px",
                    }}
                />

                <div className="relative flex items-center justify-between">
                    <Link
                        to="/"
                        className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"
                    >
                        Brainlinks <BrainLinksIcon />
                    </Link>
                    <Link to="/" className="text-xs text-white/50 transition hover:text-white lg:hidden">
                        Back home
                    </Link>
                </div>

                <div className="relative mt-10 lg:my-auto lg:mt-0">
                    <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/40">
                        Your second brain
                    </p>
                    <h2 className="mt-4 max-w-md font-display text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl">
                        Save what matters.
                        <br />
                        Find it by meaning.
                    </h2>
                    <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
                        Notes, videos and tweets in one place — searchable by meaning and
                        answerable by an assistant grounded in what you saved.
                    </p>

                    <ul className="mt-8 hidden space-y-4 sm:block">
                        {features.map((feature) => (
                            <li key={feature.title} className="flex gap-3">
                                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/80">
                                    {feature.icon}
                                </span>
                                <div>
                                    <p className="text-sm font-medium text-white">{feature.title}</p>
                                    <p className="mt-0.5 max-w-xs text-xs leading-relaxed text-white/45">
                                        {feature.body}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>

                <p className="relative mt-10 hidden text-[11px] text-white/30 lg:block">
                    Built for people who save more than they remember.
                </p>
            </aside>

            <main className="flex min-h-[55vh] items-center justify-center px-5 py-12 sm:px-8 lg:min-h-screen">
                <div className="w-full max-w-[390px]">
                    <Link
                        to="/"
                        className="hidden items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-700 lg:inline-flex"
                    >
                        <ArrowLeftGlyph />
                        Back to home
                    </Link>

                    <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 lg:mt-10">
                        {title}
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-slate-500">{subtitle}</p>

                    <div className="mt-8">{children}</div>
                    <div className="mt-6">{footer}</div>
                </div>
            </main>
        </div>
    );
}
