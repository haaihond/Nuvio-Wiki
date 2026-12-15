import type { Theme } from 'vitepress'
import { defineAsyncComponent } from 'vue'
import WikiLayout from './WikiLayout.vue'
import './coolify/app.css'
import './fonts.css'
import './custom.css'
import './tools.css'

export default {
  Layout: WikiLayout,
  enhanceApp({ app }) {
    app.component('P2PGenerator', defineAsyncComponent(() => import('./components/P2PGenerator.vue')))
    app.component('NuvioQuickstart', defineAsyncComponent(() => import('./components/NuvioQuickstart.vue')))
    app.component('NuvioTraktBridge', defineAsyncComponent(() => import('./components/NuvioTraktBridge.vue')))
    app.component('NuvioToolsContainer', defineAsyncComponent(() => import('./components/NuvioToolsContainer.vue')))
    app.component('NuvioProfileTransfer', defineAsyncComponent(() => import('./components/NuvioProfileTransfer.vue')))
    app.component('NuvioConfigurationProfiles', defineAsyncComponent(() => import('./components/NuvioConfigurationProfiles.vue')))
  }
} satisfies Theme
