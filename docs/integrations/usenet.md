# Usenet

This guide will help you set up Usenet inside Nuvio. Before we jump straight in, however, I'll first give you a short crash course on Usenet.

If you're already familiar with Usenet, feel free to skip straight to the setup guide. If you want to learn more about Usenet, check out [the Usenet subreddit and its wiki](https://www.reddit.com/r/usenet/).

## 3 things you need to know (if you're used to torrents)

1. **No seeders needed:** Unlike torrents, which are peer-to-peer (P2P), Usenet uses a client-server model. You download files directly from massive, high-speed servers. This means you can often max out your internet connection speed, even when downloading obscure files, without relying on anyone "seeding" them. Download speeds and availability depend on your Usenet provider and whether the required articles are still available.

2. **Retention:** Because providers host these files on physical drives, they can't necessarily keep them forever. Retention refers to how long a provider stores articles, usually expressed in days. High-end providers retain articles for years. However, articles can become unavailable before the retention limit due to takedowns or missing articles.

3. **Obfuscation:** Uploaders often hide files by scrambling their names (e.g., naming a movie file `abc123xyz.part01.rar`). This is called obfuscation. It makes finding content directly on Usenet difficult, which is why indexers are so useful. The indexer provides an **NZB file**, which acts as a blueprint containing references to the articles your client needs to download and assemble into the original file.

A basic Usenet setup usually looks like this:

| Component | What it does |
| :--- | :--- |
| Usenet provider | Gives you access to Usenet servers |
| Search tool or indexer | Helps you find Usenet posts |
| Newsreader / NZB client | Connects to your provider and retrieves articles |

Since Nuvio has a native Usenet client built in, you don't need to set up a separate NZB client such as SABnzbd or NZBGet. All you need is a Usenet provider and an indexer.

---

## Setting up Usenet in Nuvio

### Step 1: Start the Usenet setup

1. Go to Settings, scroll down to Integrations, and select "Usenet".
2. Enable Usenet using the button at the top of the page, then enable "Search built-in indexers".
3. After this, press "Set up from phone" to make the next steps easier.

### Step 2: Add your provider credentials

1. On your phone, add an NNTP provider and fill in your credentials. Leave the port set to `563`, the standard port for encrypted NNTP connections, unless you know what you're doing.
2. Test the provider and, if it works, save your settings. If it doesn't work, check whether your login credentials and server hostname are correct. Server hostnames often follow the format `news.domain.com`, such as `news.newshosting.com` or `news.eweka.nl`.
3. You can add multiple providers. If you want better article availability, it's recommended to have at least one backup provider on a different backbone. A backbone is the underlying Usenet server network that a provider uses. Providers on different backbones may have articles that are missing from your primary provider.

#### Tune your provider connections (recommended on Android TV)

After saving your provider, **we recommend running Tune connections on the TV and network you use for playback**. Nuvio checks how many simultaneous connections your account accepts, then downloads test articles to compare speeds across ports and connection counts. This helps you choose settings that make good use of your connection and avoid playback stalls caused by the provider refusing extra connections.

1. **Before you start**, allow about two minutes and check your data allowance. The test often downloads more than **1 GB** and can use up to about **4 GB** on a fast connection. If you have a prepaid block account, this comes out of your balance.
2. Stop playback and pause any downloads on other devices that use the same provider account. Connections already in use can make the account limit appear lower than it is.
3. On your TV, open **Settings → Integrations → Usenet**, select your saved provider, and choose **Tune connections → Start**.
4. Review the recommended port and connection allowance. Select **Apply** to save the changes, or **Close** if Nuvio reports that your current settings are already the best choice.

If you add a backup provider, choose one on a different *backbone* (the underlying Usenet server network) for better article availability. Run **Tune connections** separately for each provider, since each account can have a different connection limit.

### Step 3: Configure your indexer

1. Proceed to the Indexer tab and select "Add Newznab indexer". Indexer managers such as NZBHydra2 can also be added here.
2. Enter your indexer's **API key** and configure the other settings to your liking.
3. You can add as many Newznab instances as you like, one for each indexer. Using multiple indexers is recommended for greater coverage.
4. Make sure to test each indexer. If the test fails, check the following:
   - Make sure your API key is correct.
   - Verify that the indexer URL is entered correctly.
   - Check whether the API path is correct for your indexer. Some indexers, such as altHUB, may require a leading slash in the API path (e.g., `/api`).

### Customize how Usenet results look (optional) [Android TV Only]

Starting with [NuvioTV 1.2.0-beta.5](https://github.com/NuvioMedia/NuvioTV/releases/tag/1.2.0-beta.5), you can use the Debrid name and description templates for built-in Usenet results. You can use the editor without a Debrid account.

1. On your TV, go to **Settings → Integrations → Usenet → Search results** and turn on **Use Debrid formatting**. It is off by default.
2. To edit the templates, return to **Settings → Integrations**, open **Connected Services**, and find **Formatting**. Under **Web editor**, select **Open web editor**.
3. Scan the QR code on your phone, or open the address shown on the TV in a browser on a computer on the same network. Edits apply to all sources using those templates. Media servers use them when **Use for media servers** is enabled under **Formatting**.

With the default templates, Usenet results use the Debrid layout. The **Instant** and **Ready** labels appear only on Debrid results. If a template produces no text, the result keeps its usual text.

To switch just Usenet back to its usual layout, turn off **Use Debrid formatting**. To restore the default templates for all sources that use them, select **Reset formatting** under **Connected Services → Formatting**.

## Finally

You're all set! The page offers several other settings to tweak. These already have their own descriptions, so I won't go over them here.

I'm one of the two developers behind Nuvio's native Usenet engine and the author of this wiki. If you encounter a bug, have a feature request, have suggestions for the wiki, or simply have questions about Usenet or your setup, feel free to [hit me up on Discord](https://discord.com/users/1111319111977406557). I'm always happy to help, and feedback is more than welcome!

If you're enjoying the Usenet integration and would like to support my work and its continued development, feel free to [buy me a coffee on Ko-fi](https://ko-fi.com/haaihond). It's entirely optional but greatly appreciated!


