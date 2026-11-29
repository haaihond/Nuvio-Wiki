# Naming your Usenet addon and results (in testing)

You can edit this setting both directly with the remote, or with your phone. I personally recommend using your phone, since it's easier to type on there.

There are two names you can change in Nuvio’s Usenet settings. **Usenet addon name** is the name of the built-in addon and its shared tab on the results screen. **Result label format** controls what you see on each individual result.

For example, you might want one tab called **Nuvio Usenet**, but still want to see which indexer found each release. Set the addon name to `Nuvio Usenet` and the result format to `usenet {indexer.name}`. Now a result from altHUB says **usenet altHUB**, and one from DrunkenSlug says **usenet DrunkenSlug**. Both show up under the same **Nuvio Usenet** tab.


Say you added altHUB to Nuvio and called it `My Usenet` during setup. `{indexer.customName}` shows **My Usenet**. `{indexer.name}` shows **altHUB** if that’s the name the indexer reports. If the indexer doesn’t report a name, Nuvio uses **My Usenet**.

With NZBHydra2, you might call the connection `My Hydra`. A single search through that connection can return releases from altHUB, DrunkenSlug, and other indexers. `{indexer.customName}` shows **My Hydra** for all of them. `{indexer.name}` can show a different name on each result because Hydra reports which indexer found it. If Hydra leaves that detail out for a result, the label falls back to **My Hydra**.

## What can go in a result label?

You can mix plain text and variables however you like. `usenet {indexer.name}` adds a prefix, and `{indexer.name} via {indexer.aggregator}` can show **altHUB via NZBHydra2**. The second example is handy if you only search through Hydra. On a direct indexer, the aggregator value is blank, so the `via` you typed would still show.

| Variable | What it shows |
| --- | --- |
| `{indexer.name}` | The name the indexer reports. Through Hydra, this is the upstream indexer name for that result. |
| `{indexer.customName}` | Whatever you called the connection in Nuvio. |
| `{indexer.aggregator}` | `NZBHydra2` for results through Hydra. Blank for direct results. |
| `{indexer.host}` | The indexer’s advertised website hostname, or its API hostname if no website is given. Through Hydra, it shows the Hydra API hostname. |
| `{indexer.url}` | The website URL reported by the endpoint you connected to. |
| `{indexer.tagline}` | The tagline reported by that endpoint, if it has one. |

The **Usenet addon name** field is plain text. The variables go in **Result label format** because their values can differ from one release to the next.


## Finally

I hope this guide helped you out, if you have any feedback or further questions feel free to [hit me up on Discord](https://discord.com/users/1111319111977406557). Here you can also request new features for Usenet, this one specifically was requested by a user in the Nuvio discord.

If you're enjoying the Usenet integration and would like to support my work and help cover the hosting costs of this wiki, feel free to [buy me a coffee on Ko-fi](https://ko-fi.com/haaihond). It's entirely optional but greatly appreciated.
