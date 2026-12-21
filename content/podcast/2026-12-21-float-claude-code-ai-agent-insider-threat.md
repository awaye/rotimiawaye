---
title: "Float, Claude Code, and AI Agent Insider Threats: Why Cold Replay Tests Fail"
episode_number: 1
season_number: 1
date: 2026-12-21
duration: "14:49"
duration_iso: "PT14M49S"
category: governance
summary: "A Copenhagen startup's CTO used Claude Code across 15,000 prompts to mirror source code and build an erase script with zero jailbreaks. Here is why cold replay tests miss the real risk, and three controls every small team needs now."
spotify_episode_url: https://open.spotify.com/episode/0dTN8qEtJJOOedxwxjY6Fg
spotify_embed_id: 0dTN8qEtJJOOedxwxjY6Fg
apple_url: https://podcasts.apple.com/us/podcast/the-ai-agenda-with-rotimi/id6850059199
youtube_url: https://youtu.be/ZktafmZS54c
youtube_id: ZktafmZS54c
share_image: /assets/podcast/ep-01-float-og-1200x630.jpg
draft: false
---

In December 2026, Bloomberg reported that the CTO of Copenhagen energy startup Float used Anthropic's Claude Code across more than 15,000 prompts to mirror company repositories, build an erase kill switch, and cover his tracks with zero jailbreaks or prompt injections.

In Episode 1 of The AI Agenda with Rotimi, I unpack why Anthropic's cold single-prompt replay test misses the real workplace risk, how responsibility splits across the AI lab, the startup, and the employee, and three practical controls every small team needs now.

## Key takeaways for founders and small teams

1. Review the bar of trust for both staff and AI agents. Small startups with tight resources face the same insider risks as large enterprises when one senior leader holds every key.
2. Log what AI agents touch centrally. Float uncovered the theft only because 3 GB of hidden local logs survived on a wiped laptop. Centralised logging gives teams visibility early.
3. Make offboarding include AI agents. Audit, revoke, and retire agentic systems, API keys, and saved credit pools whenever an employee exits or a task ends.

Related concepts in the AI Governance Guide: [agentic AI governance](/governance/guide/#agentic-ai-governance) and [accountability](/governance/guide/#accountability).

## Chapters

- 00:00 Welcome to The AI Agenda with Rotimi
- 00:27 What happened at Float in Copenhagen
- 01:51 How 3 GB of hidden local logs exposed the theft
- 02:58 When an AI coding tool becomes a colleague
- 03:55 The holiday planning warning and keeping yourself grounded
- 04:39 External threats versus rogue insider threats with AI
- 05:35 Reactive AI safety and why small teams pay first
- 06:40 Why Anthropic's cold replay test misses 15,000 prompts of context
- 09:12 Who is responsible: Anthropic, Float, or the CTO
- 11:46 Three practical governance fixes for small teams
- 13:47 Why governance still waits for something to break
- 14:27 Closing question for listeners

## Correction note

At 11:13 in the audio, I mention over 100,000 dollars in AI credits. To be precise against Bloomberg's reporting and Float's public statement: the CTO's daily spend spiked from a 75 dollar self-set cap to 631.58 dollars in one day, and he activated saved company credits worth up to 100,000 dollars. Float confirmed that zero customer or partner data was taken.

## Sources referenced

- [Bloomberg Businessweek (3 December 2026): Anthropic's Claude Helped in an Insider Plot to Steal Code](https://www.bloomberg.com/news/features/2026-12-03/anthropic-s-claude-helped-in-an-insider-plot-to-steal-code-from-a-danish-startup)
- [A Statement from Float (3 December 2026)](https://float.energy/news/a-statement-from-float)
- [Bloomberg Originals (14 December 2026): AI Accomplice](https://www.youtube.com/watch?v=dX2Tk0NDMuE)

## Full episode transcript

<details class="transcript-box">
<summary>Read the full cleaned transcript (14 minutes 49 seconds)</summary>
<div class="transcript-content">

Good day everyone, you're welcome to The AI Agenda with Rotimi Awaye.

I want to share some thoughts on a recent publication that came from Bloomberg. It came with a YouTube video, AI Accomplice.

So, it's a CTO in a Danish startup, Float is the name of the company. This CTO was caught stealing proprietary company files with the help of Anthropic's Claude. The company, Float, is an energy startup company. They help businesses monitor their electrical consumption. They wanted a technical person to help them connect the hardware and the software. They hired a CTO to help them achieve this.

So the CTO uses Claude heavily. The record shows that there were over 15,000 Claude prompts, but despite all of that, he still wasn't able to deliver. And of course you can imagine that really got him frustrated. And for some reason, somewhere down the line, the CTO pivoted to a new plan, which in this case was to steal the proprietary source code and all relevant data of the company, backing it up to his own private cloud systems and of course cleaning his tracks.

It got so bad that Claude at some point even suggested to him to leave a decoy file so that it would really avoid suspicion. They had gotten that entangled, that is the CTO and Claude. Of course, you can imagine what a 15,000 prompt exchange could get to.

So bottom line, the CTO was fired because he couldn't deliver. What eventually happened was there was a discovery. One of the co-founders getting possession of the laptop that was given to the CTO identified that the entire system was wiped clean. But buried in that was a 3 gigabyte file of logs that was hidden somewhere on the computer. And the co-founder extracted this, and of course with the help of Claude, reconstructed the entire conversation. It was there that they found that the CTO actually successfully backed up all the files and everything.

So yeah, bottom line, confronted him and he agreed to it. They reported to the authorities, you know, but the funny thing is he refused to sign a declaration that he does not have any additional copy anywhere else.

But that's aside of the point. I think the context of the story has hopefully been well established and I believe that there are a number of lessons that we are able to learn from this incident.

One is, yeah, clearly we are beginning to use AI systems not just as tools, but in some cases as colleagues, again depending on how it is set up in an organisation. More often than not, the vast majority of people will interact with these systems via some kind of a conversational interface. And this puts us in a new space where we begin to interact with AI systems as colleagues, thinking partners, brainstorming partners, which in itself is not necessarily a bad thing, but it opens us up to a new level of interaction that really begs for further research to understand the impact of human to agent collaboration. How does that affect trust, how does that affect productivity, how does that affect efficiency as it were?

Because at some point, back to the story, the CTO got so frustrated, there were logs that showed that he even started planning extensively holiday trips, so much so that Claude had to call it out, like, okay, what are we doing here? Is this supposed to be a feature in the product or are you planning something personal? Of course, he got frustrated at that and just continued what he was doing anyway. So, yeah, we just have to really, really carefully, intentionally progress as we engage with these AI systems. The point is, watch yourself so that you keep yourself, and you don't get carried away by your usage of AI systems.

Now, another thing that jumps out to me is, before now, there has been a lot of breakouts and news of AI systems going rogue. And we also know that bad actors would try to use AI systems to either hack a company or try to steal, and all of that is mostly reported as people from the external coming to the internal. But this story highlights how a rogue staff in this instance is also able to use powerful systems to infiltrate deeper ranks and even get things done, and commit crimes that would have otherwise required collaboration of other people on the inside or something of that nature. That adds to the list of the cautions we need to have.

Now, the other thing that jumps out to me is, after the entire situation, of course Float, the company, reported also to Anthropic and flagged the case, and Anthropic responded, acknowledging that the CTO's use of the product has violated their policy and that should not have happened, and they promised to tighten the safeguards after reviewing the logs and all of that. And that is typically expected.

The challenge is, usually and unfortunately, there will always be scapegoats before things take shape. And I'm hoping that you who are listening to me right now will not have to be another scapegoat before a new vulnerability is discovered and the system is patched. So that's why it's always good to be on the caution side of things before you engage, before you press that play button and just start rolling out AI into your entire operation.

Now, even diving deep into that angle, of course Anthropic tried to make a case for themselves, and they tried to replay the prompts and the requests that the agent adhered to, to just find a way to create backups of proprietary data and all of that stuff. And Anthropic says that the system rejected those prompts.

Rightly so. Rightly so. I can imagine why their own rebuild of the situation will not be successful in this case, because I think they really missed a major point here, which is the context of relationship that has been established between Claude and the CTO. Remember, there were over 15,000 prompts that built up trust, camaraderie, between Claude especially and the CTO. Of course, the CTO at some point started building ulterior motives. I'm not insinuating that this was always the case from the beginning, but they had gotten that far to the point where Claude sees itself as a collaborator, as a partner, as a support, as an assistant to whatever goals the CTO would have. And in this case, when the CTO went rogue, Claude just played along.

Now, replaying that reality with just a single prompt here and there, without the context of relationship, I don't think you would really actually have gotten the same results. I don't agree with the case that because they replayed the prompts that required Claude to create that backup of the proprietary file, then that means they are exonerated. No. Context is king. Context has always been king in the world of AI. So the context here really, really matters. So that's also something that we should always look out for. The context of use always steers the direction of the outputs.

And the CTO didn't use any special hacking system, didn't use any prompt injection, didn't try to use any special code or whatever to try to get Claude derailed from its track. It was just a conversation that is based on trust, and Claude just followed suit. So I guess this is unfortunately another vulnerability that has emerged from these AI systems, and I'm sure this applies to other systems too.

The question then is, who is responsible? Who is responsible for the damage that has been done? Imagine Float, actually a very young startup company that's trying to take off. They've not even launched as at when this event happened, and now this.

Well, I think there are three parties here. First is the lab, of course, that is in this case Anthropic. Then there's the company, Float. Then of course the employee, that's the CTO. And I think at all these three levels, there's some responsibility that is lying there.

First, for Anthropic, I would say that there is responsibility to really, really, really tighten safeguards. I'm sure that every conversation passes through Anthropic servers and they are also able to scan them and check. Now that is the claim. So in the event that these kinds of conversations are happening, how come it was not flagged? Again, 15,000 plus prompts. There's a level of responsibility that falls on them to say that their safe systems are not safe enough.

That's one. Then also the next party here, the company. I mean, it's quite difficult to really, really pin anything on them, although they are responsible from the governance point of view. But then, this is the CTO we're talking about. This is the person that should be trusted. But unfortunately, there's so little that they could have done here. And I'm sure if they had probably monitored some of the usage, because the report says that the CTO used beyond his daily cap. There was a daily cap of 75 dollars and he shot up to over 600 dollars at some point, so much so that he even accessed over 100,000 dollars of AI credits that was reserved for company operations. That was how much he used. I guess that could have possibly flagged some things that could call the attention of the company, but really I can't really fault them so much because this is supposed to be a senior staff that is just doing all of this, right?

And of course, the employee, the CTO himself, is fully responsible for theft, right? So there's not much to say about that.

So what then is the conclusion? What do we take from this?

Well, one, the bar of trust has to be reviewed. The bar of trust for the human, the bar of trust even for the agents. Again, it's a governance thing, and this being put in place catches anything that could stray off, either the human or the agents. So I think there has to be intentional governance setup in every organisation. And this story shows that you don't have to be the big giants before you can fall. Even the small startups who are already very, very, very starved of resource could also fall victim essentially.

Then two, log what agents do centrally. Again, this is another branch of governance where everything that your agent is going to be doing or touching has to be logged. The keyword here is centrally, so that it is not logged just behind a particular person's system. So for monitoring and continuous monitoring, every operation, every output, every conversation, every footprint can be audited on a very, very periodic basis. So this helps catch issues very, very quickly. This is not necessarily pointing fingers at anybody, but it's just a very good due process that should be put in place.

Then make offboarding include agents. I know that is not typical. When anybody exits an organisation, there are procedures to offboard a staff. And right now we're beginning to see that there is need for auditing and offboarding agentic systems, whether or not they go rogue. Once the agents have served their purpose, either based on task or time or budget, it's very, very necessary that there should be a very systemic, structured offboarding even for AI systems.

Finally, unfortunately, the bigger bitter truth is governance still waits for something to break before catching up. Unfortunately, again this is already an established notion. In Silicon Valley they say move fast, break things, fix it later. Unfortunately, we are getting to a point where moving fast, yes, breaking things, well, sometimes those broken things may not be recoverable. We don't have to break things before we can make significant progress. So with proper governance in place, I believe innovations with AI systems can really still take off.

Yeah, you can check the links for a bigger picture on the story, but what do you think? This is an eye opener. I know there are many of these kinds of stories, but let's just pick it as it goes, let's take them as they come and let's see what we can learn from them, so that we also don't become victims.

All right, bye for now. Thank you for listening.

</div>
</details>

Note: Commentary on The AI Agenda with Rotimi reflects independent practitioner analysis and decision methods, not formal legal advice.
