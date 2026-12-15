import * as React from 'react'
import Link from 'fumadocs-core/link'
import { DocsDescription, DocsTitle } from 'fumadocs-ui/layouts/notebook/page'
import { Rocket } from 'reicon-react/icons/Rocket'
import { MonitorPhone } from 'reicon-react/icons/MonitorPhone'
import { Settings } from 'reicon-react/icons/Settings'
import { Plug2 } from 'reicon-react/icons/Plug2'
import { StarFall3 } from 'reicon-react/icons/StarFall3'
import { BookOpen } from 'reicon-react/icons/BookOpen'
import { VideoPlay2 } from 'reicon-react/icons/VideoPlay2'
import { Puzzle } from 'reicon-react/icons/Puzzle'
import { MedalStars } from 'reicon-react/icons/MedalStars'
import { MessageQuestion2 } from 'reicon-react/icons/MessageQuestion2'
import { Activity2 } from 'reicon-react/icons/Activity2'
import { ArrowRight } from 'reicon-react/icons/ArrowRight'
import { Link3 } from 'reicon-react/icons/Link3'
import { CoolCallout } from './cool-callout'
import { MediaCard, MediaCardGroup } from './media-card'
import { NuvioLogo } from './nuvio-logo'

export function homeHeadings(nl: boolean) {
  return [
    { depth: 2, url: '#start', title: nl ? 'Aan de slag' : 'Get started' },
    { depth: 2, url: '#guides', title: nl ? 'Handleidingen' : 'Browse guides' },
    { depth: 2, url: '#help', title: nl ? 'Hulp' : 'Get help' },
    { depth: 2, url: '#community', title: nl ? 'Community' : 'Community' }
  ]
}

type HomeProps = { nl: boolean; root: string; base: string }
type Guide = [string, string, typeof Rocket]

function Guides({ links }: { links: Guide[] }) {
  return <div className="wiki-link-grid">
    {links.map(([href, title, Icon]) => (
      <Link key={href} href={href} className="method-card inline-flex items-center gap-2 rounded-lg p-2 text-fd-foreground transition-colors hover:bg-fd-accent">
        <Icon className="size-4.5 shrink-0 text-fd-primary" weight="Filled" aria-hidden />
        <span>{title}</span>
        <ArrowRight className="ms-auto size-4 shrink-0 text-fd-muted-foreground" aria-hidden />
      </Link>
    ))}
  </div>
}

export function WikiHome({ nl, root, base }: HomeProps) {
  const [start, guides, help] = homeHeadings(nl)
  // Both mock device screens are always dark.
  const logo = base + 'logo.png'
  return <div className="not-prose wiki-home">
    <DocsTitle>{nl ? 'Nuvio gebruiken' : 'Get started with Nuvio'}</DocsTitle>
    <DocsDescription>{nl ? 'Installeer Nuvio, voeg je eerste add-ons toe en stel je speler in.' : 'Install Nuvio, connect your first add-ons and set up playback on any device.'}</DocsDescription>
    <CoolCallout id="start" icon={Rocket} title={start.title}>
      <p>{nl ? 'Nieuw bij Nuvio? Volg de snelstartgids of kies je apparaat.' : 'New to Nuvio? Follow the quick start guide or choose your device.'}</p>
      <MediaCardGroup>
        <MediaCard href={root + 'quick-start'} title={nl ? 'Snel aan de slag' : 'Quick start guide'}>
          <div className="wiki-art-orbits"><NuvioLogo base={base} /></div>
        </MediaCard>
        <MediaCard href={root + 'installation/'} title={nl ? 'Installatie' : 'Installation guides'}>
          <div className="wiki-art-devices">
            <div className="wiki-art-screen"><img src={logo} alt="" /></div>
            <div className="wiki-art-phone"><img src={logo} alt="" /></div>
          </div>
        </MediaCard>
        <MediaCard href={base + 'tools'} title={nl ? 'Alle tools' : 'Explore tools'}>
          <div className="wiki-art-tools"><img src={base + 'tools_icon_coloured.webp'} alt="" /></div>
        </MediaCard>
      </MediaCardGroup>
    </CoolCallout>
    <CoolCallout id="guides" icon={BookOpen} title={guides.title}>
      <Guides links={[
        [root + 'overview', nl ? 'Overzicht' : 'How Nuvio works', MonitorPhone],
        [root + 'features', 'Features', StarFall3],
        [root + 'integrations/addons', 'Add-ons', Puzzle],
        [root + 'integrations/', nl ? 'Integraties' : 'Integrations', Plug2],
        [root + 'settings/', nl ? 'Instellingen' : 'Settings', Settings],
        [root + 'settings/player', nl ? 'Speler' : 'Player settings', VideoPlay2]
      ]} />
    </CoolCallout>
    <CoolCallout id="help" icon={MedalStars} title={help.title}>
      <Guides links={[
        [base + 'tools/setup-doctor', 'Setup Doctor', MedalStars],
        [base + 'status', nl ? 'Servicestatus' : 'Service status', Activity2],
        [root + 'troubleshooting', nl ? 'Problemen oplossen' : 'Troubleshooting', Settings],
        [root + 'faq', 'FAQ', MessageQuestion2],
        [root + 'glossary', nl ? 'Begrippenlijst' : 'Glossary', BookOpen],
        [root + 'official-links', nl ? 'Officiële links' : 'Official links', Link3]
      ]} />
    </CoolCallout>
  </div>
}
