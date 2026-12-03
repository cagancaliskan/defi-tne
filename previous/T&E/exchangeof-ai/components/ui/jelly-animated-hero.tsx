/* `kinfe123/jelly-animated-hero` — 21st.dev demo id 6415.
   Installed 20 Sep 2026 from the authenticated MCP `get_component` payload (the saved
   CLI login in ~/.config/21st/auth.json is expired; the registry answers 401).

   THIS FILE IS THE AUTHOR'S SOURCE, KEPT FOR REFERENCE, AND IT CANNOT RENDER HERE.
   It is not imported by the product. Two of its lines are refused by the browser before
   any of our rules get a say:

     · `<img src="https://cdn.21st.dev/assets/mirror/…png">` — `next.config.ts` sets
       `img-src 'self' data: blob:`. Blocked.
     · `<video src="https://ease-one.vercel.app/bg/something.mp4">` — there is no
       `media-src`, so it falls to `default-src 'self'`. Blocked.

   That is CLAUDE.md rule 8 ("zero third-party network requests"), and the CSP is how the
   browser enforces it, so the component is broken as shipped rather than merely
   non-compliant. It also imports `next/link` pointed at farmui.com, which rule 11 bans.

   The founder's decision (20 Sep 2026) was to keep the layout and self-host substitute
   media. `components/landing/hero.tsx` is that build: same gradient, same type scale,
   same jelly entrance, our own still served from `public/`, our copy from
   `messages/<locale>/landing.json`, and every link through `@/i18n/navigation`. This
   file stays so the diff between the two is readable.

   SECURITY-R1 SEC-059 (fix round): the two media URLs themselves are dropped from the source
   (`src=""`) — the lines above still say what they were — so no copy of this file, rendered
   anywhere, reaches a third-party host. Nothing else in the author's markup is touched. */
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function FUIHeroWithJelly(){
  return (
    <section className="relative text-white    bg-[linear-gradient(to_bottom,#fff,#000_30%,#000_98%)] dark:bg-[linear-gradient(to_bottom,#000_10%,#000_30%,#000_98%)] ">
      <div className="px-2 mx-auto sm:px-6 md:px-0">
        <div className="pt-32 p md:pt-40 ">
          <div className="pb-12 text-center md:pb-16">
            <h1
              className="mb-6 border-y border-none text-5xl max-w-3xl mx-auto font-normal tracking-tighter dark:text-white md:text-6xl  text-transparent mx-auto md:text-6xl bg-clip-text bg-gradient-to-b from-red-200 via-blue-200 to-white p-4"
              data-aos="zoom-y-out"
              data-aos-delay={150}
            >
              Manage your sales and analytics in one place.
              <br className="max-lg:hidden" />
              looking for
            </h1>
            <div className="relative mx-auto max-w-3xl">
              <p
                className="mb-8 text-lg text-gray-400"
                data-aos="zoom-y-out"
                data-aos-delay={300}
              >
                Simple is a modern website builder powered by AI that changes
                how companies create user interfaces together.
              </p>
              <div
                className="absolute left-0 top-0 h-80 w-[90%] opacity-60 overflow-x-hidden bg-[rgb(54,157,253)] bg-opacity-40 blur-[337.4px]"
                style={{ transform: "rotate(-30deg)" }}
              />
              <div className="relative before:absolute before:inset-0 before:border-y before:border-none before:[border-image:linear-gradient(to_right,transparent,theme(colors.slate.300/.8),transparent)1]">
                <div
                  className="mx-auto z-20 max-w-xs mt-[-20px] mb-[20px] sm:flex sm:justify-center items-center sm:max-w-none gap-5"
                  data-aos="zoom-y-out"
                  data-aos-delay={450}
                >
                  <Link
                    href="https://farmui.com/templates/ease"
                    className="group inline-flex text-lg gap-x-2 mt-2 backdrop-blur-md text-white justify-center items-center py-3 px-5 ml-3 w-fit rounded-xl border duration-200 group bg-page-gradient border-white/30 text-md font-geistSans hover:border-zinc-600 hover:bg-transparent/10 hover:text-zinc-100"
                  >
                    Buy this template
                    <div className="flex overflow-hidden relative justify-center items-center ml-1 w-5 h-5">
                      <ArrowUpRight className="absolute transition-all duration-500 group-hover:translate-x-4 group-hover:-translate-y-5" />
                      <ArrowUpRight className="absolute transition-all duration-500 -translate-x-4 -translate-y-5 group-hover:translate-x-0 group-hover:translate-y-0" />
                    </div>
                  </Link>
                </div>
              </div>
            </div>
          </div>
          {/* Hero image */}

          <div className="relative ">
            <div className="absolute top-0 right-0 left-0 mx-auto mt-12 max-w-6xl ">
              <img
                src=""
                className="w-full rounded-3xl  shadow-lg bg-transparent"
                alt=""
              />
            </div>
          </div>
          <video
            autoPlay
            loop
            muted
            playsInline
            src=""
            className="overflow-hidden min-w-screen border-black mt-[-100px]"
          />
          <div
            className="mx-auto max-w-full  h-50 bg-black"
            data-aos="zoom-y-out"
            data-aos-delay={600}
          ></div>
        </div>
      </div>
    </section>
  );
}
