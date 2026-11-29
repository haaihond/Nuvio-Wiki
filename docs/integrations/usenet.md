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

### Step 4: Choose how Usenet results are sorted (optional)

When several releases match the same movie or episode, a **sorting profile** decides which ones appear first. On Android TV, go to **Settings → Integrations → Usenet → Search results → Sorting profile**. You can also open the **Sorting** tab when setting up Usenet from your phone.

**Balanced** is a good starting point if you want high-quality releases at a manageable size. If you usually pick a release for a particular reason, such as source quality, file size, or suitability for an SDR TV, choose the profile that matches that preference.

| Sorting profile | How it orders results |
| --- | --- |
| **Current sorting** | Keeps your existing sort order, such as best resolution, largest file, smallest file, newest post, or indexer priority. |
| **Balanced** | Favours quality tiers and trusted release groups, with a preference for movies under **30 GB** and episodes under **5 GB**. |
| **Best Quality** | Prioritizes remuxes, high-quality encodes, and trusted release groups. For example, a **1080p Blu-ray remux** ranks above a **4K WEB-DL**. There is no preferred size limit. |
| **Smaller Files** | Favours 1080p web releases and efficient codecs, with a preference for movies under **12 GB** and episodes under **2 GB**. |
| **1080p / SDR** | Favours 1080p and 720p releases without HDR or Dolby Vision labels. This is a useful starting point for an SDR TV. |
| **Custom profile** | Lets you define quality tiers, set preferred sizes, and decide how much release-group rules affect the order. |

The sizes in **Balanced** and **Smaller Files** are preferences. For example, a 35 GB movie can still appear under **Balanced**. If you want to exclude releases above a particular size, set a maximum size in the search filters.

#### Create a custom sorting profile

On your phone, open the **Sorting** tab, choose the preset closest to what you want, then select **Customize**.

1. **Define your quality tiers.** Group the resolutions and sources you consider comparable, then put your favourite tier first. For example, if you usually choose a 1080p Blu-ray remux over a 4K WEB-DL, put the remux in the higher tier.
2. **Set preferred sizes.** Movies and episodes have separate settings. For season packs, Nuvio uses the size per episode when the episode count is known.
3. **Arrange your sorting priorities.** Nuvio compares them from top to bottom. Put **Quality tier** above **Within preferred size** if you want the higher tier to win first, with size deciding between releases in the same tier. Reverse those priorities if you would choose a smaller release even when a higher-quality version is available.
4. **Add rules where they help.** For example, choose **Release group**, enter a group you trust, and select **Add score**. Place **Rule score** immediately below **Quality tier** to give that group preference within each tier. Place it above **Quality tier** if you want the group preference to outweigh the tier.
5. **Preview and save.** Select **Preview sorting** to see how your choices order a set of sample releases. When the releases you would pick appear near the top, select **Save** to apply the profile to native Usenet results on your current TV profile.
   
## Finally

You're all set! The page offers several other settings to tweak. These already have their own descriptions, so I won't go over them here.

I'm one of the two developers behind Nuvio's native Usenet engine and the author of this wiki. If you encounter a bug, have a feature request, have suggestions for the wiki, or simply have questions about Usenet or your setup, feel free to [hit me up on Discord](https://discord.com/users/1111319111977406557). I'm always happy to help, and feedback is more than welcome!

If you're enjoying the Usenet integration and would like to support my work and its continued development, feel free to [buy me a coffee on Ko-fi](https://ko-fi.com/haaihond). It's entirely optional but greatly appreciated!


