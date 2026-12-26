import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  IdCard,
  LayoutDashboard,
  LibraryBig,
  MapPin,
  Megaphone,
  PlayCircle,
  UsersRound,
} from "lucide-react";
import { ExploreCard, type ExploreItem } from "@/components/member/ExploreCard";
import { LinkStatusCard } from "@/components/member/LinkStatusCard";
import { HomeAnnouncements } from "@/components/member/HomeAnnouncements";
import { InstallHelp } from "@/components/member/InstallHelp";
import { NotificationPrompt } from "@/components/member/NotificationPrompt";
import { WeekStrip } from "@/components/member/WeekStrip";
import { READ_COOKIE } from "@/lib/announcements-read";
import { pushPublicKey } from "@/lib/notifications";
import { dayLabel, devotionalHref } from "@/lib/devotional-view";
import { lagosToday } from "@/lib/devotionals";
import { site } from "@/lib/site";
import { publishedSermons } from "@/lib/sermon-data";
import { getMemberSession } from "./session";
import { latestDevotional } from "./devotionals";
import { homeData } from "./home-data";
import { readPreferences } from "./preferences";
import { readingStreak } from "./streak";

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

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TZ });

function eventWhen(iso: string) {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString("en-GB", { day: "numeric", timeZone: TZ }),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone: TZ }),
    time: d.toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }),
  };
}

export default async function MemberHome() {
  const [member, latest, data, publicKey, streak, prefs, jar, [sermon]] = await Promise.all([
    getMemberSession(),
    latestDevotional(),
    homeData(),
    pushPublicKey(),
    readingStreak(),
    readPreferences(),
    cookies(),
    publishedSermons({ limit: 1 }),
  ]);
  const now = new Date();
  const today = lagosToday();
  const isToday = latest?.date === today;
  const explore: ExploreItem[] = [
    {
      href: "/app/devotional",
      icon: LibraryBig,
      label: "Devotional",
      eyebrow: latest ? (isToday ? "Today" : "Latest") : "Daily",
      hint: latest?.title ?? "A fresh word each morning",
      photo: "/bg-img/bg-4.png",
      focus: "50% 35%",
    },
    sermon
      ? {
          href: `/app/media/${sermon.id}`,
          icon: PlayCircle,
          label: "Sermons",
          eyebrow: "Latest sermon",
          hint: sermon.title,
          photo: sermon.video.thumbnailUrl,
          remote: true,
        }
      : { href: "/app/media", icon: PlayCircle, label: "Sermons", eyebrow: "Watch", hint: "Messages from our services", photo: "/bg-img/bg-5.png", focus: "50% 40%" },
    { href: "/app/community", icon: UsersRound, label: "Community", eyebrow: "Together", hint: "Prayer and fellowship", photo: "/bg-img/bg-3.png", focus: "50% 70%" },
    { href: "/app/me/details", icon: IdCard, label: "My details", eyebrow: "You", hint: "Keep them up to date", photo: "/bg-img/bg-1.png", focus: "40% 40%" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <LinkStatusCard member={member} />
      <NotificationPrompt publicKey={publicKey} context="home" />

      {/* Greeting and today's word together, in navy and gold, with any church announcement on top. */}
      <section className="relative overflow-hidden rounded-3xl bg-navy text-white">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-orange/15 blur-3xl" />
        <HomeAnnouncements
          items={data.announcements.map((n) => ({ id: n.id, title: n.title, body: n.body, when: shortDay(n.publishAt) }))}
          userId={member.userId}
          read={jar.get(READ_COOKIE)?.value ?? ""}
        />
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
                href="/app/devotional/past"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/25 px-5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Past devotionals <ArrowRight className="h-4 w-4" aria-hidden />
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
          <WeekStrip week={data.week} streak={streak} showStreak={prefs.showStreak} />

          <section aria-labelledby="explore">
            <SectionTitle>
              <span id="explore">Explore</span>
            </SectionTitle>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {explore.map((item) => (
                <ExploreCard key={item.label} item={item} />
              ))}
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
                        {shortDay(n.publishAt)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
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
              <Link href="/app/devotional/past" className="px-2">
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

          <InstallHelp variant="banner" skipIos />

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
