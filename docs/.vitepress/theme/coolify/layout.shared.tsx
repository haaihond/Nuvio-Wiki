/**
 * Coolify Docs (coollabsio/coolify-docs), Apache-2.0, Copyright 2025 Andras Bacsai.
 * Modified for Nuvio Wiki; see THIRD_PARTY_NOTICES.md for source, revision and changes.
 */
import * as React from 'react';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import type { DocsSlots } from 'fumadocs-ui/layouts/notebook';
import { Heart } from 'reicon-react/icons/Heart';
import { NuvioLogo } from './nuvio-logo';
import { DiscordInfo, GithubInfo } from './social';
import { mobileSearchTriggerSlots, mobileSidebarSlots } from './mobile-header-controls';

type SharedLayoutOptions = BaseLayoutProps & {
  slots?: BaseLayoutProps['slots'] & Pick<DocsSlots, 'sidebar'>;
};

function WikiNavTitle({ base }: { base: string }) {
  return (
    <>
      <NuvioLogo base={base} className="size-6 shrink-0" />
      <span className="font-semibold tracking-tight">Nuvio Wiki</span>
    </>
  );
}

export function baseOptions(base: string, home: string): SharedLayoutOptions {
  return {
    links: [
      {
        type: 'icon',
        url: 'https://github.com/haaihond/Nuvio-Wiki',
        text: 'GitHub',
        label: 'GitHub',
        icon: <GithubInfo />,
        external: true,
      },
      {
        type: 'icon',
        url: 'https://discord.gg/nuvio',
        text: 'Discord',
        label: 'Discord',
        icon: <DiscordInfo />,
        external: true,
      },
      {
        type: 'icon',
        url: 'https://ko-fi.com/haaihond',
        text: 'Ko-fi',
        label: 'Ko-fi',
        icon: (
          <>
            <Heart className="size-4" size={16} weight="Filled" aria-hidden="true" />
            <span>Ko-fi</span>
          </>
        ),
        external: true,
      },
    ],
    nav: {
      url: home,
      title: <WikiNavTitle base={base} />,
    },
    slots: {
      searchTrigger: mobileSearchTriggerSlots,
      sidebar: mobileSidebarSlots,
    },
    themeSwitch: {
      enabled: false,
    },
  };
}
