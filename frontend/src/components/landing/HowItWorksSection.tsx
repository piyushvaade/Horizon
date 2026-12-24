import { useEffect, useRef, useState } from 'react';

const PROCESS_STAGES = [
  {
    step: '01',
    title: 'Accounting data.',
    description: 'Tally records provide structured financial information.',
  },
  {
    step: '02',
    title: 'Financial intelligence.',
    description: 'Business transactions are organized and analyzed.',
  },
  {
    step: '03',
    title: 'AI-assisted insights.',
    description: 'Questions are answered using supporting financial evidence.',
  },
  {
    step: '04',
    title: 'Owner-controlled sharing.',
    description: 'The business decides what information lenders can access.',
  },
  {
    step: '05',
    title: 'Lending assessment.',
    description:
      'Lenders evaluate financial performance and repayment capacity.',
  },
] as const;

export function HowItWorksSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="fluid-section bg-[var(--horizon-white)] border-b border-[var(--horizon-border)]"
    >
      <div className="max-w-3xl space-y-3 mb-12">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--horizon-emerald)]">
          How Horizon Works
        </p>
        <h2
          id="how-it-works-heading"
          className="section-heading font-semibold text-[var(--horizon-ink)]"
        >
          From accounting data to informed decisions.
        </h2>
      </div>

      {/* Desktop Connected Grid / Mobile Vertical Timeline */}
      <ol className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        {PROCESS_STAGES.map((stage, index) => (
          <li
            key={stage.step}
            style={{ transitionDelay: `${index * 60}ms` }}
            className={`relative rounded-2xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)]/70 p-5 flex flex-col justify-between gap-4 transition-all duration-500 motion-reduce:transition-none ${
              inView
                ? 'opacity-100 translate-y-0'
                : 'opacity-95 translate-y-0'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--horizon-forest)] text-xs font-semibold text-white tabular-nums">
                {stage.step}
              </span>
              {index < PROCESS_STAGES.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`hidden lg:block h-px flex-1 bg-[var(--horizon-border)] transition-transform origin-left duration-500 motion-reduce:transition-none ${
                    inView ? 'scale-x-100' : 'scale-x-75'
                  }`}
                />
              )}
            </div>

            <div>
              <h3 className="text-base font-semibold text-[var(--horizon-ink)]">
                {stage.title}
              </h3>
              <p className="mt-1.5 text-sm text-[var(--horizon-muted)] leading-relaxed">
                {stage.description}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
