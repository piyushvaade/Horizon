import { useEffect } from 'react';
import { AIIntelligenceSection } from '../components/landing/AIIntelligenceSection';
import { BusinessOwnerSection } from '../components/landing/BusinessOwnerSection';
import { ConsentAndTrustSection } from '../components/landing/ConsentAndTrustSection';
import { FinalCTASection } from '../components/landing/FinalCTASection';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { LenderSection } from '../components/landing/LenderSection';
import { PlatformCapabilities } from '../components/landing/PlatformCapabilities';

export function LandingPage() {
  useEffect(() => {
    document.title = 'Horizon — Financial Clarity. Shared Confidence.';
  }, []);

  return (
    <main className="public-page bg-[var(--horizon-ivory)] text-[var(--horizon-ink)]">
      <LandingNavbar />
      <HeroSection />
      <PlatformCapabilities />
      <BusinessOwnerSection />
      <LenderSection />
      <HowItWorksSection />
      <AIIntelligenceSection />
      <ConsentAndTrustSection />
      <FinalCTASection />
      <LandingFooter />
    </main>
  );
}
