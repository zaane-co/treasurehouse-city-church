import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  IdCard,
  LayoutDashboard,
  LibraryBig,
  MapPin,
  Megaphone,
  PlayCircle,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { LinkStatusCard } from "@/components/member/LinkStatusCard";
import { InstallHelp } from "@/components/member/InstallHelp";
import { dayLabel, devotionalHref } from "@/lib/devotional-view";
import { formatDay, lagosToday } from "@/lib/devotionals";
import { site } from "@/lib/site";
import { getMemberSession } from "./session";
import { latestDevotional } from "./devotionals";
import { homeData, type WeekDay } from "./home-data";

export const metadata: Metadata = { title: "Home" };

const TZ = "Africa/Lagos";

function greeting(now: Date) {
  const hour = Number(now.toLocaleString("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TZ }));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function SectionTitle({ children, href, more }: { children: React.ReactNode; href?: string; more?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-lg font-semibold text-foreground">{children}</h2>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline">
          {more ?? "See all"} <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function Shortcut({ href, icon: Icon, label, hint }: { href: string; icon: LucideIcon; label: string; hint: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-2xl border border-(--soft-line) bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-accent-dark hover:shadow-md lg:p-5"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-(--soft-2) text-accent-ink transition-colors group-hover:bg-navy group-hover:text-accent">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span>
        <span className="block font-semibold text-foreground">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </Link>
  );
}

/** Monday to Sunday: a gold tick on each day with a devotional, today ringed. */
function WeekStrip({ week }: { week: WeekDay[] }) {
  const read = week.filter((d) => d.hasDevotional).length;
  return (
    <section className="rounded-3xl border border-(--soft-line) bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-foreground">This week</h2>
          <p className="text-xs text-muted">
            {read === 0 ? "Devotionals for this week will appear here." : `${read} ${read === 1 ? "devotional" : "devotionals"} so far this week`}
          </p>
        </div>
        <Link href="/app/devotional" className="text-sm font-medium text-accent-ink hover:underline">
          All
        </Link>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5">
        {week.map((d) => {
          const letter = formatDay(d.date, { weekday: "narrow" });
          const dot = (
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition-colors sm:h-11 sm:w-11 ${
                d.hasDevotional
                  ? "bg-navy text-accent"
                  : d.isFuture
                    ? "bg-(--soft-1) text-muted/60"
                    : "bg-(--soft-2) text-muted"
              } ${d.isToday ? "ring-2 ring-accent-dark ring-offset-2 ring-offset-card" : ""}`}
            >
              {d.hasDevotional ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : Number(d.date.slice(8))}
            </span>
          );
          return (
            <li key={d.date} className="flex flex-col items-center gap-1.5">
              <span className={`text-[0.7rem] font-semibold ${d.isToday ? "text-accent-ink" : "text-muted"}`}>{letter}</span>
              {d.hasDevotional ? (
                <Link href={devotionalHref(d.date)} aria-label={`Devotional for ${dayLabel(d.date)}`}>
                  {dot}
                </Link>
              ) : (
                <span aria-label={dayLabel(d.date)}>{dot}</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function eventWhen(iso: string) {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString("en-GB", { day: "numeric", timeZone: TZ }),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone: TZ }),
    time: d.toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }),
  };
}

export default async function MemberHome() {
  const [member, latest, data] = await Promise.all([getMemberSession(), latestDevotional(), homeData()]);
  const now = new Date();
  const today = lagosToday();
  const isToday = latest?.date === today;

  return (
    <div className="flex flex-col gap-6">
      <LinkStatusCard member={member} />

      {/* Greeting and today's word together, in navy and gold. */}
      <section className="relative overflow-hidden rounded-3xl bg-navy text-white">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-orange/15 blur-3xl" />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10 lg:p-9">
          <div>
            <p className="text-sm text-white/65">
              {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ })}
            </p>
            <h1 className="mt-1.5 text-[1.75rem] font-semibold leading-tight lg:text-[2.4rem]">
              {greeting(now)}
              {member.firstName ? `, ${member.firstName}` : ""}
            </h1>
            <p className="mt-2 max-w-md text-sm text-white/75 lg:text-base">
              We&apos;re glad you&apos;re here. Take a few quiet minutes with God&apos;s word today.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {latest ? (
                <Link
                  href={devotionalHref(latest.date)}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-foreground transition-transform active:scale-[0.98]"
                >
                  <BookOpen className="h-4 w-4" aria-hidden />
                  {isToday ? "Read today's devotional" : "Read the latest devotional"}
                </Link>
              ) : null}
              <Link
                href="/app/devotional"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/25 px-5 text-sm font-semibold text-white hover:bg-white/10"
              >
                All devotionals <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-center rounded-2xl bg-white/[0.07] p-5 ring-1 ring-white/10 lg:p-6">
            {latest ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
                    {isToday ? "Today's word" : "Latest word"}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/80">{isToday ? "Today" : dayLabel(latest.date)}</span>
                </div>
                <p className="mt-3 text-lg font-semibold leading-snug">{latest.title}</p>
                {latest.keyVerse && (
                  <blockquote className="mt-3">
                    <p className="font-verse line-clamp-4 text-[1.1rem] leading-relaxed text-white/90">“{latest.keyVerse.text}”</p>
                    <footer className="mt-2 text-sm font-semibold text-accent">{latest.keyVerse.reference}</footer>
                  </blockquote>
                )}
              </>
            ) : (
              <>
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Today&apos;s word</span>
                <p className="mt-3 text-lg font-semibold">Fresh each morning</p>
                <p className="mt-1 text-sm text-white/75">
                  A key verse, a short message and a prayer, ready when you open the app. The first one is on its way.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <WeekStrip week={data.week} />

          <section aria-labelledby="explore">
            <SectionTitle>
              <span id="explore">Explore</span>
            </SectionTitle>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Shortcut href="/app/devotional" icon={LibraryBig} label="Devotionals" hint="Every day's message" />
              <Shortcut href="/app/media" icon={PlayCircle} label="Sermons" hint="Watch and listen" />
              <Shortcut href="/app/community" icon={UsersRound} label="Community" hint="Prayer and fellowship" />
              <Shortcut href="/app/me/details" icon={IdCard} label="My details" hint="Keep them up to date" />
            </div>
          </section>

          <section>
            <SectionTitle>Coming up</SectionTitle>
            {data.events.length === 0 ? (
              <p className="rounded-2xl bg-(--soft-1) px-4 py-4 text-sm text-muted">No events planned yet. New ones will show here.</p>
            ) : (
              <ul className="grid gap-3 md:grid-cols-3">
                {data.events.map((e) => {
                  const w = eventWhen(e.startsAt);
                  return (
                    <li key={e.id} className="flex gap-3 rounded-2xl border border-(--soft-line) bg-card p-4">
                      <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-navy py-2 leading-none text-white">
                        <span className="text-lg font-bold">{w.day}</span>
                        <span className="mt-0.5 text-[0.65rem] font-semibold uppercase text-accent">{w.month}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-foreground">{e.title}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          <Clock className="h-3.5 w-3.5" aria-hidden /> {w.time}
                        </span>
                        {e.location && (
                          <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden /> {e.location}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <SectionTitle href="/app/inbox" more="Inbox">
              From the church
            </SectionTitle>
            {data.news.length === 0 ? (
              <p className="rounded-2xl bg-(--soft-1) px-4 py-4 text-sm text-muted">No announcements yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.news.map((n) => (
                  <li key={n.id} className="flex gap-3 rounded-2xl border border-(--soft-line) bg-card p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--soft-2) text-accent-ink">
                      <Megaphone className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-foreground">{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{n.body}</span>
                      <span className="mt-1 block text-xs text-muted">
                        {new Date(n.publishAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TZ })}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-9">
          <section className="rounded-3xl border border-(--soft-line) bg-card p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy text-base font-bold text-accent">
                {member.initials}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-foreground">{member.name}</span>
                <span className="block text-xs text-muted">{site.name}</span>
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 divide-x divide-(--soft-line) rounded-2xl bg-(--soft-1) py-3 text-center">
              <Link href="/app/devotional" className="px-2">
                <span className="flex items-center justify-center gap-1.5 text-2xl font-bold text-foreground">
                  <BookOpen className="h-5 w-5 text-accent-ink" aria-hidden />
                  {data.thisMonth}
                </span>
                <span className="mt-0.5 block text-xs text-muted">Devotionals this month</span>
              </Link>
              <Link href="/app/inbox" className="px-2">
                <span className="flex items-center justify-center gap-1.5 text-2xl font-bold text-foreground">
                  <Bell className="h-5 w-5 text-accent-ink" aria-hidden />
                  {data.unread}
                </span>
                <span className="mt-0.5 block text-xs text-muted">Unread messages</span>
              </Link>
            </div>
          </section>

          <section className="rounded-3xl border border-(--soft-line) bg-card p-5">
            <h2 className="flex items-center gap-2 font-semibold text-foreground">
              <CalendarDays className="h-5 w-5 text-accent-ink" aria-hidden /> Service times
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {site.serviceTimes.map((s) => (
                <li key={s.label} className="rounded-xl bg-(--soft-1) px-3.5 py-2.5">
                  <span className="block text-sm font-semibold text-foreground">{s.label}</span>
                  <span className="block text-xs text-muted">{s.time}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {site.address}
            </p>
          </section>

          <InstallHelp variant="banner" />

          {member.isStaff && (
            <Link
              href="/admin"
              className="flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-4 hover:border-accent-dark"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--soft-2) text-foreground">
                <LayoutDashboard className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-foreground">Staff dashboard</span>
                <span className="block text-sm text-muted">You also have a staff role.</span>
              </span>
              <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
