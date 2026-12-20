---
title: "Hybrid search measured: what alpha and the fusion method do to a ranking"
slug: hybrid-search-alpha-fusion
description: "One merge worked out by hand, then alpha from 0 to 1 and both fusion methods of Weaviate measured on three public datasets."
authors: [ivan]
tags: [vector-search]
image: ./figures/hero.png
---

![The title Hybrid search measured beside a drawing of a keyword list and a vector list that merge into one list, with an alpha slider between them.](figures/hero.png)

If you're setting up [vector search](https://docs.weaviate.io/weaviate/concepts/search/vector-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-vector-search) over your documents, or a retrieval system for an agent's memories, you want the best possible results at the top of the list. That's the part a person reads and the part an agent works with. In [hybrid search](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-hybrid-concept), what ends up there depends partly on two settings, and you can change both on each query with no new import.

Those two settings are **alpha** and the [**fusion method**](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-fusion-strategies#fusion-strategies), and they're easy to leave alone. Together they decide how a [keyword](https://docs.weaviate.io/weaviate/concepts/search/keyword-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-keyword-search) result list and a vector result list become one list. In this post, I work one merge out by hand and then measure both settings on three public datasets.

<!-- truncate -->

In [Weaviate](https://weaviate.io/?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-weaviate-home), the server's defaults are an [alpha of 0.75](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-alpha#alpha-parameter) and [relative score fusion](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-relative-score-fusion#relative-score-fusion). I'd start with that pair too, because on the three datasets below it scored above keyword search alone and above vector search alone. The lead over vector search is clear on only one of them, so score both plain searches on your own queries before you touch alpha.

No other alpha beat the default by a clear margin. The fusion method made a clear difference on one dataset, where relative score fusion came out ahead of [ranked fusion](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-ranked-fusion#ranked-fusion).

## Two queries that one search method gets wrong

Let's start with two queries from [SciFact](https://github.com/allenai/scifact), a public dataset of scientific claims and paper abstracts. Each claim is a query, and the dataset says which abstracts are relevant to it. For the two claims below, exactly one abstract is.

The first query is `Vitamin D deficiency effects the term of delivery.` Here are the titles of the first three results of keyword search and of vector search for it:

| Rank | Keyword search | Vector search |
|---|---|---|
| 1 | Vitamin D insufficiency and the blunted PTH response in established osteoporosis: the role of magnesium deficiency | Association between maternal serum 25-hydroxyvitamin D level and pregnancy and neonatal outcomes: systematic review and meta-analysis of observational studies. |
| 2 | Vitamin D status: measurement, interpretation, and clinical application. | Vitamin D: The "sunshine" vitamin. |
| 3 | Vitamin D: The "sunshine" vitamin. | Vitamin D and obesity: current perspectives and future directions. |

The relevant abstract is the one about maternal serum and pregnancy outcomes. Vector search puts it first, and keyword search puts it at rank 18. Keyword search scores a document by the query words it holds. This abstract misses "deficiency", "effects" and "term", and that leaves it behind abstracts that hold more of the query.

And no, "effects" isn't my typo. SciFact spells the claim that way, and I ran every query as the dataset has it.

The second query is `Ivermectin is used to treat onchocerciasis.` The same two lists for this one:

| Rank | Keyword search | Vector search |
|---|---|---|
| 1 | “Rapid-Impact Interventions”: How a Policy of Integrated Control for Africa's Neglected Tropical Diseases Could Benefit the Poor | Olmesartan-based therapies: an effective way to improve blood pressure control and cardiovascular protection. |
| 2 | Interaction of cytosine arabinoside and lovastatin in human leukemia cells. | Long term pharmacotherapy for obesity and overweight: updated meta-analysis. |
| 3 | Obesity, type 2 diabetes, and cancer: the insulin and IGF connection. | Use of macrolides in mother and child and risk of infantile hypertrophic pyloric stenosis: nationwide cohort study |

This time keyword search is right. The relevant abstract is the first keyword result, and vector search has it at rank 59. Of the query words, the abstract holds only "onchocerciasis", and that one word was enough for keyword search.

So each method is wrong once, and hybrid search is supposed to fix both.

## Merging two result lists

Keyword search gives every result a [BM25 score](https://docs.weaviate.io/weaviate/concepts/search/keyword-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-bm25#bm25-parameters). A higher score is better, and there is no fixed top. The first result scored 11.0954 for the vitamin D query and 3.7813 for the ivermectin query.

On the vector side, every result comes with a [cosine distance](https://docs.weaviate.io/weaviate/config-refs/distances?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-distance-metrics#available-distance-metrics), and a lower distance is better. For the merge, Weaviate turns it around and uses 1 minus the distance, so the relevant abstract of the vitamin D query gets a vector score of 0.7773. That can't just be added to its keyword score of 6.2744. A fusion method is a rule for getting around the problem.

With both methods, each side runs its own search and, by default, asks for at least 100 results, whatever limit you set. Alpha is the weight of the vector side, and 1 minus alpha is the weight of the keyword side.

Here's how the two settings fit together:

![A query goes to keyword search and vector search, alpha weighs the two sides, ranked fusion or relative score fusion decides what counts, and one merged list comes out.](figures/fusion.png)

**Ranked fusion** looks only at positions. From each side a document gets weight / (position + 60), where the weight is that of the side. The formula counts positions from 0, so the first result enters as 0 and the 18th as 17. A document that a side didn't return gets nothing from that side.

Let's work that sum out for the vitamin D query at alpha 0.5, for the relevant abstract and for the document that ends up first:

```text
relevant abstract (document 2425364)
  keyword: rank 18, 0.50 / (17 + 60) = 0.006494
  vector:  rank 1,  0.50 / (0 + 60)  = 0.008333
  sum 0.014827, rank 6 of the merged list

first of the merged list (document 13312471)
  keyword: rank 1,  0.50 / (0 + 60)  = 0.008333
  vector:  rank 4,  0.50 / (3 + 60)  = 0.007937
  sum 0.016270
```

The relevant abstract moves from rank 18 on the keyword side to rank 6. The scores themselves play no part. At alpha 0.5, first place is worth 0.008333 on either side, whatever score earned it.

**Relative score fusion** keeps the scores. On each side it stretches the scores of the results that were fetched, so that the best one becomes 1 and the worst one becomes 0. Then it multiplies by the weight of the side and adds the two.

The same pair of documents at alpha 0.5, this time with relative score fusion:

```text
keyword scores of the 100 results run from 3.0302 to 11.0954
vector scores of the 100 results run from 0.6463 to 0.7773

relevant abstract (document 2425364)
  keyword: score 6.2744, scaled to 0.4022, times 0.50 = 0.201123
  vector:  score 0.7773, scaled to 1.0000, times 0.50 = 0.500000
  sum 0.701123, rank 4 of the merged list

first of the merged list (document 13312471)
  keyword: score 11.0954, scaled to 1.0000, times 0.50 = 0.500000
  vector:  score 0.7413,  scaled to 0.7256, times 0.50 = 0.362814
  sum 0.862814
```

Now the relevant abstract is at rank 4. The scale starts at the worst fetched score of 3.0302, so its keyword score of 6.2744 comes out at 0.4022.

## What alpha changes

Now, let's move alpha. The next table has the rank of the relevant abstract for both queries, at every alpha and with both fusion methods:

| Alpha | Vitamin D, ranked | Vitamin D, relative score | Ivermectin, ranked | Ivermectin, relative score |
|---|---|---|---|---|
| 0.0 | 18 | 18 | 1 | 1 |
| 0.1 | 16 | 17 | 1 | 1 |
| 0.2 | 12 | 9 | 1 | 1 |
| 0.3 | 12 | 8 | 1 | 1 |
| 0.4 | 9 | 6 | 1 | 1 |
| 0.5 | 6 | 4 | 2 | 1 |
| 0.6 | 4 | 3 | 3 | 3 |
| 0.7 | 4 | 2 | 8 | 8 |
| 0.75 | 4 | 2 | 15 | 10 |
| 0.8 | 4 | 1 | 23 | 14 |
| 0.9 | 2 | 1 | 39 | 32 |
| 1.0 | 1 | 1 | 59 | 59 |

Alpha 0.0 is keyword search alone and alpha 1.0 is vector search alone. In between, the two queries pull in opposite directions. With relative score fusion, alpha 0.6 puts both abstracts at rank 3, and no alpha puts both first.

Two queries show what a setting does. They can't tell you where to put it, and for that we need every query of a dataset.

## Running the sweep on three datasets

Every run uses [Weaviate 1.41.3](https://github.com/weaviate/weaviate/releases/tag/v1.41.3). The vectors come from the open model [`BAAI/bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5), and the keyword side uses the BM25 defaults, [a `k1` of 1.2 and a `b` of 0.75](https://docs.weaviate.io/weaviate/config-refs/indexing/inverted-index?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-bm25-settings#bm25). The title and the text of a document go into one property, and both sides read that same string.

The three datasets are the copies that the [BEIR benchmark](https://github.com/beir-cellar/beir) keeps on [Hugging Face](https://huggingface.co/BeIR):

- SciFact has 5,183 abstracts and 300 test queries.
- [NFCorpus](https://www.cl.uni-heidelberg.de/statnlpgroup/nfcorpus/) has 3,633 medical documents and 323 queries.
- [FiQA](https://sites.google.com/view/fiqa/home) has 57,638 posts on financial questions and 648 queries.

Every search asks for 100 results. Alpha goes from 0 to 1 in steps of 0.1, and I added the default of 0.75.

I score every setting with [**nDCG@10**](https://en.wikipedia.org/wiki/Discounted_cumulative_gain#Normalized_DCG), which runs from 0 to 1, and higher is better. Every relevant document among the first ten results of a query earns credit, and the credit shrinks the lower the document stands. The sum is divided by that of a perfect list, and the numbers below are means over all test queries of a dataset.

## Results on the three datasets

A pale green line in the chart marks the default alpha of 0.75. Mind the y-axis: it doesn't start at 0, and every panel covers the same span of 0.20, so you can compare the slopes. This is nDCG@10 against alpha:

![Three panels plot nDCG@10 against alpha on SciFact, NFCorpus and FiQA, with lines for both fusion methods, both plain searches and the default alpha of 0.75.](figures/sweep.png)

In numbers, this is nDCG@10 for the two plain searches, the default and the best alpha of each fusion method:

| Dataset | Keyword search alone | Vector search alone | Default: relative score fusion, alpha 0.75 | Best of relative score fusion | Best of ranked fusion |
|---|---|---|---|---|---|
| SciFact | 0.6673 | 0.7127 | 0.7245 | 0.7303 at alpha 0.6 | 0.7191 at alpha 0.9 |
| NFCorpus | 0.3071 | 0.3429 | 0.3572 | 0.3572 at alpha 0.6 and 0.75 | 0.3559 at alpha 0.8 |
| FiQA | 0.2367 | 0.4014 | 0.4111 | 0.4115 at alpha 0.7 | 0.4014 at alpha 1.0 |

So does hybrid search beat the two plain searches? **The default scored above both of them on all three datasets.**

How far can you trust the gaps, though? Scores can move slightly when the same data is imported again, so I loaded each dataset three times. Between those imports a mean moved by at most 0.0015, and a gap smaller than that can be noise. The chart and the table above show the first import.

A bigger gap can still come from which queries happen to be in the test set, so I counted queries too. The best alphas also have a head start, because each one is picked on the same queries it is scored on. This table shows on how many queries the default scored higher and lower than another search, with ties left out:

| The default against | SciFact, 300 queries | NFCorpus, 323 queries | FiQA, 648 queries |
|---|---|---|---|
| Keyword search alone | 79 higher, 44 lower | 130 higher, 70 lower | 339 higher, 63 lower |
| Vector search alone | 37 higher, 26 lower | 99 higher, 63 lower | 124 higher, 94 lower |
| Relative score fusion at its best other alpha | 26 higher, 29 lower (alpha 0.6) | 75 higher, 65 lower (alpha 0.6) | 60 higher, 54 lower (alpha 0.7) |
| Ranked fusion at alpha 0.75 | 32 higher, 28 lower | 87 higher, 65 lower | 169 higher, 99 lower |

Against keyword search alone, the lead is clear on all three. Against vector search alone, it's clear on NFCorpus and borderline on FiQA. On SciFact the mean is higher too, but 37 queries against 26 don't settle it.

Is another alpha better? On SciFact, alpha 0.6 is 0.0058 ahead, but 245 of the 300 queries scored the same with both and the rest split too evenly to call. On NFCorpus, alpha 0.6 and the default tie at 0.3572. On FiQA, alpha 0.7 is 0.0004 ahead, which is less than a fresh import can move a mean there. **These runs give no reason to move the default alpha.**

What if you use the [TypeScript client](https://docs.weaviate.io/weaviate/client-libraries/typescript?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-typescript-client) and never set alpha? It sends an alpha of 0.5 and leaves the fusion method to the server. On FiQA, that gave 0.3769, so vector search alone did better with 0.4014. That isn't so everywhere: on SciFact, 0.5 scored 0.7293, above the default's 0.7245. If you want 0.75 from that client, set `alpha` yourself.

### Where the fusion method matters

The fusion method clearly matters on FiQA. At the default alpha, ranked fusion reached 0.3854 and relative score fusion 0.4111, and the table has 169 queries against 99. **On FiQA, ranked fusion didn't get above vector search alone at any alpha.** The other two datasets don't settle the question, although the queries on NFCorpus lean towards relative score fusion.

My guess is that ranked fusion can't tell a strong list from a weak one. It keeps only positions, so a keyword result earns the same for its place however far its score is below the best one. On FiQA the keyword side is far weaker than the vector side, and that is where ranked fusion lost. No run here isolates that. A sweep on SciFact with the keyword side weakened on purpose would test it.

From alpha 0.75 up, and with the default of 100 results per side, ranked fusion only reorders what vector search found. Even the last vector result gets more from its position than the first keyword result, so keyword search can't bring in a document that vector search missed.

## Measuring on your own data

I ran all of this on English texts about science, nutrition and finance, with one small embedding model and no agent memories. That says little about your data, so I'd run the same comparison on it. You need queries, and for each query the documents that answer it. Run every query with keyword search, with vector search and at each alpha with both fusion methods, then score the lists.

In the results, look at three things in this order:

1. The scores of keyword search alone and vector search alone. If the keyword side is much weaker, I'd stay away from ranked fusion, because on FiQA it scored below vector search alone at the default alpha.
2. The gap between the best setting and the default, and the count of queries that scored higher and lower.
3. How far the scores move across fresh imports, so you know which gaps are noise.

The [hybrid search page of the Weaviate docs](https://docs.weaviate.io/weaviate/search/hybrid?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-hybrid-howto) shows how to set alpha and the fusion method in each client.

If you have a question, or a dataset where the default alpha loses clearly, post it in the [Weaviate forum](https://forum.weaviate.io).
