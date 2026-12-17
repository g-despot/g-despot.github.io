---
title: "Hybrid search measured: what alpha and the fusion method do to a ranking"
slug: hybrid-search-alpha-fusion
description: "One merge worked out by hand, then alpha from 0 to 1 and both fusion methods of Weaviate measured on three public datasets."
authors: [ivan]
tags: [vector-search]
---

If you're setting up [vector search](https://docs.weaviate.io/weaviate/concepts/search/vector-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-vector-search) over your documents, or a retrieval system for an agent's memories, you want the best possible results at the top of the list. That's the part a person reads and the part an agent works with. In [hybrid search](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-hybrid-concept), what ends up there depends partly on two settings, and you can change both on each query with no new import.

Those two settings are **alpha** and the [**fusion method**](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-fusion-strategies#fusion-strategies), and they're easy to leave alone. Together they decide how a [keyword](https://docs.weaviate.io/weaviate/concepts/search/keyword-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-keyword-search) result list and a vector result list become one list. In this post, I work one merge out by hand and then measure both settings on three public datasets.

<!-- truncate -->

In [Weaviate](https://weaviate.io/?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-weaviate-home), the server's defaults are an [alpha of 0.75](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-alpha#alpha-parameter) and [relative score fusion](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-relative-score-fusion#relative-score-fusion). On the three datasets below, that pair scored above keyword search alone and above vector search alone. The lead over vector search is clear on only one of them. No other alpha beat the default by a clear margin. The fusion method made a clear difference on one dataset, where relative score fusion came out ahead of [ranked fusion](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-ranked-fusion#ranked-fusion).

## Two queries that one search method gets wrong

Let's start with two queries from [SciFact](https://github.com/allenai/scifact), a public dataset of scientific claims and paper abstracts. Each claim is a query, and the dataset says which abstracts are relevant to it. For the two claims below, exactly one abstract is.

The first query is `Vitamin D deficiency effects the term of delivery.` Here are the titles of the first three results of keyword search and of vector search for it:

| Rank | Keyword search | Vector search |
|---|---|---|
| 1 | Vitamin D insufficiency and the blunted PTH response in established osteoporosis: the role of magnesium deficiency | Association between maternal serum 25-hydroxyvitamin D level and pregnancy and neonatal outcomes: systematic review and meta-analysis of observational studies. |
| 2 | Vitamin D status: measurement, interpretation, and clinical application. | Vitamin D: The "sunshine" vitamin. |
| 3 | Vitamin D: The "sunshine" vitamin. | Vitamin D and obesity: current perspectives and future directions. |

The relevant abstract is the one about maternal serum and pregnancy outcomes. Vector search puts it first, and keyword search puts it at rank 18. Keyword search scores a document by the query words it holds. This abstract holds "vitamin", "d" and "delivery", and it misses "deficiency", "effects" and "term". That leaves it behind abstracts that hold more of them, and the first keyword result has "deficiency" right in its title.

And no, "effects" isn't my typo. SciFact spells the claim that way, and I ran every query as the dataset has it.

The second query is `Ivermectin is used to treat onchocerciasis.` The same two lists for this one:

| Rank | Keyword search | Vector search |
|---|---|---|
| 1 | “Rapid-Impact Interventions”: How a Policy of Integrated Control for Africa's Neglected Tropical Diseases Could Benefit the Poor | Olmesartan-based therapies: an effective way to improve blood pressure control and cardiovascular protection. |
| 2 | Interaction of cytosine arabinoside and lovastatin in human leukemia cells. | Long term pharmacotherapy for obesity and overweight: updated meta-analysis. |
| 3 | Obesity, type 2 diabetes, and cancer: the insulin and IGF connection. | Use of macrolides in mother and child and risk of infantile hypertrophic pyloric stenosis: nationwide cohort study |

This time keyword search is right. The relevant abstract is the first keyword result, and vector search has it at rank 59. Of the query words, the abstract holds only "onchocerciasis", and that one word was enough for keyword search.

So each method is wrong once, and hybrid search is supposed to fix both. Let's see what it has to work with.

## What the keyword side and the vector side score

Keyword search gives every result a [BM25 score](https://docs.weaviate.io/weaviate/concepts/search/keyword-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-bm25#bm25-parameters). A higher score is better, and there is no fixed top. For the vitamin D query the first result scored 11.0954 and the relevant abstract 6.2744. For the ivermectin query the first result scored 3.7813, so the scale changes from query to query.

On the vector side, every result comes with a [cosine distance](https://docs.weaviate.io/weaviate/config-refs/distances?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-distance-metrics#available-distance-metrics), and a lower distance is better. For the merge, Weaviate turns it around and uses 1 minus the distance. The relevant abstract of the vitamin D query has a distance of 0.2227, which becomes a vector score of 0.7773.

The two kinds of score can't be added as they are. A keyword score of 11.0954 and a vector score of 0.7773 say nothing about each other. A fusion method is a rule for getting around that.

## Merging two result lists

Both methods start the same way. Each side runs its own search and, by default, asks for at least 100 results, whatever limit you set. Alpha is the weight of the vector side, and 1 minus alpha is the weight of the keyword side.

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

I didn't take either formula on trust. The sweep script works both merges out again from the keyword list and the vector list, for every query and every alpha between 0 and 1. On all three datasets the first ten results were the ones Weaviate returned, in the same order, for every list.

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

Alpha 0.0 is keyword search alone and alpha 1.0 is vector search alone, so the two ends repeat the lists from the start of the post. In between, the two queries pull in opposite directions. With relative score fusion, alpha 0.6 puts both abstracts at rank 3, and no alpha puts both first.

Two queries show what a setting does. They can't tell you where to put it, and for that we need every query of a dataset.

## Running the sweep on three datasets

Every run uses [Weaviate 1.41.3](https://github.com/weaviate/weaviate/releases/tag/v1.41.3). The vectors come from the open model [`BAAI/bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5), computed outside Weaviate and sent along with the objects and the queries. The keyword side uses the BM25 defaults, [a `k1` of 1.2 and a `b` of 0.75](https://docs.weaviate.io/weaviate/config-refs/indexing/inverted-index?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-bm25-settings#bm25).

The three datasets are the copies that the [BEIR benchmark](https://github.com/beir-cellar/beir) keeps on [Hugging Face](https://huggingface.co/BeIR):

- SciFact has 5,183 abstracts and 300 test queries.
- [NFCorpus](https://www.cl.uni-heidelberg.de/statnlpgroup/nfcorpus/) has 3,633 medical documents and 323 queries.
- [FiQA](https://sites.google.com/view/fiqa/home) has 57,638 posts on financial questions and 648 queries.

Every search asks for 100 results. Alpha goes from 0 to 1 in steps of 0.1, and I added 0.75 because the default isn't on that grid.

My first run stopped on one of its own checks before it printed a score. That run kept the title and the text of a document as two searchable properties. With that layout, the first 100 keyword results of a query weren't the first 100 of the same query with a limit of 200. That happened on 290 to 295 of the 300 SciFact queries, depending on the run. So the sweep puts the title and the text into one property, and both sides read the same string.

I loaded each dataset into Weaviate three times, each time into a new collection, and ran every search on all three. Such a fresh import doesn't give exactly the same rankings every time. [How far the scores moved](#checks-fresh-imports-and-noise) comes after the results.

### What nDCG@10 and recall@100 measure

Two numbers describe each setting. Both run from 0 to 1, higher is better, and the number after the @ says how many results the metric looks at.

The first one, [**nDCG@10**](https://en.wikipedia.org/wiki/Discounted_cumulative_gain#Normalized_DCG), looks at the first ten results of a query. Every relevant document among them earns credit, and the credit shrinks the lower the document stands. Some datasets grade relevance, and there a more relevant document earns more credit. The sum is then divided by the same sum for a perfect list. That list has every relevant document of the query at the top, the most relevant first, whether the search returned it or not.

A score of 1 means that the first ten results match that perfect list. It answers the question a user would ask: is the good stuff at the top?

The second one, [**recall@100**](https://weaviate.io/blog/retrieval-evaluation-metrics?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-recall#recall), looks at the first 100 results and ignores their order. It is the share of a query's relevant documents that are somewhere in that list. It matters when something reads further down than a person does, such as a [reranker](https://docs.weaviate.io/weaviate/concepts/reranking?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-reranking), which can only promote what the first search brought in.

Both numbers in the tables are means over the test queries of a dataset.

## Results on the three datasets

The chart has one panel per dataset, and a pale green line marks the default alpha of 0.75. Mind the y-axis: it doesn't start at 0, and every panel covers the same span of 0.20, so you can compare the slopes from panel to panel. This is nDCG@10 against alpha on the first import:

![Three panels plot nDCG@10 against alpha on SciFact, NFCorpus and FiQA, with lines for both fusion methods, both plain searches and the default alpha of 0.75.](figures/sweep.png)

In numbers, this is nDCG@10 for the two plain searches, the default and the best alpha of each fusion method, on the same import:

| Dataset | Keyword search alone | Vector search alone | Default: relative score fusion, alpha 0.75 | Best of relative score fusion | Best of ranked fusion |
|---|---|---|---|---|---|
| SciFact | 0.6673 | 0.7127 | 0.7245 | 0.7303 at alpha 0.6 | 0.7191 at alpha 0.9 |
| NFCorpus | 0.3071 | 0.3429 | 0.3572 | 0.3572 at alpha 0.6 and 0.75 | 0.3559 at alpha 0.8 |
| FiQA | 0.2367 | 0.4014 | 0.4111 | 0.4115 at alpha 0.7 | 0.4014 at alpha 1.0 |

<details>
<summary>The full tables, with every alpha and with recall@100</summary>

These are nDCG@10 and recall@100 on SciFact for every alpha and both fusion methods, from the first import:

| Alpha | nDCG@10, ranked fusion | nDCG@10, relative score fusion | Recall@100, ranked fusion | Recall@100, relative score fusion |
|---|---|---|---|---|
| 0.0 | 0.6673 | 0.6673 | 0.8826 | 0.8826 |
| 0.1 | 0.6870 | 0.6786 | 0.8826 | 0.9510 |
| 0.2 | 0.6941 | 0.6977 | 0.8826 | 0.9617 |
| 0.3 | 0.7017 | 0.7066 | 0.9276 | 0.9617 |
| 0.4 | 0.7092 | 0.7166 | 0.9550 | 0.9650 |
| 0.5 | 0.7061 | 0.7293 | 0.9650 | 0.9650 |
| 0.6 | 0.7070 | 0.7303 | 0.9650 | 0.9683 |
| 0.7 | 0.7139 | 0.7286 | 0.9583 | 0.9683 |
| 0.75 | 0.7156 | 0.7245 | 0.9417 | 0.9650 |
| 0.8 | 0.7162 | 0.7218 | 0.9417 | 0.9650 |
| 0.9 | 0.7191 | 0.7171 | 0.9417 | 0.9650 |
| 1.0 | 0.7127 | 0.7127 | 0.9417 | 0.9417 |

The same columns for NFCorpus:

| Alpha | nDCG@10, ranked fusion | nDCG@10, relative score fusion | Recall@100, ranked fusion | Recall@100, relative score fusion |
|---|---|---|---|---|
| 0.0 | 0.3071 | 0.3071 | 0.2364 | 0.2364 |
| 0.1 | 0.3319 | 0.3281 | 0.2844 | 0.3015 |
| 0.2 | 0.3413 | 0.3341 | 0.2844 | 0.3085 |
| 0.3 | 0.3491 | 0.3454 | 0.2918 | 0.3111 |
| 0.4 | 0.3526 | 0.3492 | 0.3042 | 0.3132 |
| 0.5 | 0.3556 | 0.3553 | 0.3135 | 0.3176 |
| 0.6 | 0.3491 | 0.3572 | 0.3240 | 0.3206 |
| 0.7 | 0.3538 | 0.3560 | 0.3195 | 0.3214 |
| 0.75 | 0.3547 | 0.3572 | 0.3108 | 0.3229 |
| 0.8 | 0.3559 | 0.3549 | 0.3108 | 0.3235 |
| 0.9 | 0.3528 | 0.3499 | 0.3108 | 0.3226 |
| 1.0 | 0.3429 | 0.3435 | 0.3108 | 0.3108 |

The two nDCG@10 columns for NFCorpus disagree at alpha 1.0, where both should be vector search. NFCorpus has 80 documents whose text another document also has. Such twins get the same distance, the two methods order them differently, and the dataset doesn't always judge both twins alike.

And for FiQA, the largest of the three:

| Alpha | nDCG@10, ranked fusion | nDCG@10, relative score fusion | Recall@100, ranked fusion | Recall@100, relative score fusion |
|---|---|---|---|---|
| 0.0 | 0.2367 | 0.2367 | 0.5095 | 0.5095 |
| 0.1 | 0.2745 | 0.2576 | 0.5095 | 0.6506 |
| 0.2 | 0.2974 | 0.2771 | 0.5095 | 0.6619 |
| 0.3 | 0.3207 | 0.3065 | 0.5950 | 0.6666 |
| 0.4 | 0.3307 | 0.3388 | 0.6586 | 0.6779 |
| 0.5 | 0.3442 | 0.3769 | 0.6822 | 0.6823 |
| 0.6 | 0.3595 | 0.4010 | 0.6996 | 0.6883 |
| 0.7 | 0.3774 | 0.4115 | 0.6969 | 0.6905 |
| 0.75 | 0.3854 | 0.4111 | 0.6913 | 0.6928 |
| 0.8 | 0.3896 | 0.4107 | 0.6913 | 0.6940 |
| 0.9 | 0.3989 | 0.4064 | 0.6913 | 0.6946 |
| 1.0 | 0.4014 | 0.4014 | 0.6913 | 0.6913 |

</details>

So does hybrid search beat the two plain searches? **The default scored above both of them on all three datasets.** A mean can hide how many queries are behind a lead, so I counted them. This table shows on how many queries the default scored higher and lower than another search, with ties left out:

| The default against | SciFact, 300 queries | NFCorpus, 323 queries | FiQA, 648 queries |
|---|---|---|---|
| Keyword search alone | 79 higher, 44 lower | 130 higher, 70 lower | 339 higher, 63 lower |
| Vector search alone | 37 higher, 26 lower | 99 higher, 63 lower | 124 higher, 94 lower |
| Relative score fusion at its best other alpha | 26 higher, 29 lower (alpha 0.6) | 75 higher, 65 lower (alpha 0.6) | 60 higher, 54 lower (alpha 0.7) |
| Ranked fusion at alpha 0.75 | 32 higher, 28 lower | 87 higher, 65 lower | 169 higher, 99 lower |

Against keyword search alone, the lead is clear on all three. Against vector search alone, it's clear on NFCorpus and borderline on FiQA. On SciFact the mean is higher too, but 37 queries against 26 don't settle it.

Is another alpha better? On SciFact, alpha 0.6 is 0.0058 ahead, but 245 of the 300 queries scored the same with both and the rest split too evenly to call. On NFCorpus, alpha 0.6 and the default tie at 0.3572. On FiQA, alpha 0.7 is 0.0004 ahead, and a fresh import alone can move a mean there by 0.0015. **These runs give no reason to move the default alpha.**

The fusion method clearly matters on FiQA. At the default alpha, ranked fusion reached 0.3854 and relative score fusion 0.4111, and the table has 169 queries against 99. **On FiQA, ranked fusion didn't get above vector search alone at any alpha.**

The other two datasets don't settle the question. On SciFact the two methods are 0.0089 apart at the default alpha, with 32 queries against 28. On NFCorpus they are only 0.0025 apart at the default alpha, and the queries lean towards relative score fusion.

My guess is that ranked fusion can't tell a strong list from a weak one. It keeps only positions, so a keyword result earns the same for its place however far its score is below the best one. With relative score fusion, a keyword result far below the best one adds little.

On FiQA the keyword side is far weaker than the vector side, and that is where ranked fusion lost. No run here isolates that. A sweep on SciFact with the keyword side weakened on purpose would test it.

The full tables show a second thing about ranked fusion. From alpha 0.75 up, its recall@100 is exactly that of vector search alone: 0.9417, 0.3108 and 0.6913. With the default of 100 results per side, even the last vector result then gets more from its position than the first keyword result. So the merged 100 are those of vector search in a new order, and keyword search can't bring in a document that vector search missed.

What if you use the [TypeScript client](https://docs.weaviate.io/weaviate/client-libraries/typescript?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-typescript-client) and never set alpha? It sends an alpha of 0.5 and leaves the fusion method to the server. On FiQA, that gave 0.3769, so vector search alone did better with 0.4014. That isn't so everywhere: on SciFact, 0.5 scored 0.7293, above the default's 0.7245.

### Checks, fresh imports and noise

How far can you trust a gap in these tables? The script's own checks held on every import, and the folded list says what they were:

<details>
<summary>The checks in detail</summary>

- Vector search had to return what a brute-force search over the same vectors returns. The two had to share 0.99 of their first 100 results on average over the queries, and 0.85 on every single query.
- The minimum per query was 0.9 until a first FiQA run stopped on one query at 0.8900. The final runs would have passed the old minimum too: their worst queries were at 0.99, 0.95 and 0.9.
- Hybrid search at alpha 0 returned the documents of keyword search at the same limit of 100, and at alpha 1 those of vector search. Only documents with equal scores stood in another order.
- A second pass over all queries returned the same lists.
- Every keyword list had the length that the script counted from the words of the documents, capped at 100. On SciFact and FiQA almost every list is full at 100, so there the check shows little more than that.

</details>

Between the three imports of the sweep, the largest move of a mean nDCG@10 was 0.0000 on SciFact, 0.0009 on NFCorpus and 0.0015 on FiQA. Three imports are few, so I repeated keyword search, vector search and the default hybrid search on more of them. On NFCorpus and FiQA, six more imports each stayed within those numbers.

On SciFact, vector search and the default didn't move over 40 imports. Keyword search did: over 30 imports with vectors, as in the sweep, it moved by up to 0.0013. After a restart of Weaviate and a wait, it was back at the table's 0.6673 on every import.

A gap below a search's largest move across imports is noise. A gap above it can still come from which queries happen to be in the test set, and that's why I counted the queries too. Settings with a low alpha depend mostly on keyword search, so its 0.0013 matters for them. I ran those on the three imports of the sweep only.

Every "best" above also has a head start. The best alpha of a method is picked on the same test queries it is scored on, and the default gets no such help.

## Picking settings for your own data

So what can you take from these runs? I'd start with **relative score fusion at alpha 0.75**, because on these three datasets that pair had the highest score or was within 0.0058 of it. Before touching alpha, I'd score keyword search alone and vector search alone on my own queries. On FiQA those two reached 0.2367 and 0.4014, and with a keyword side that much weaker I'd stay away from ranked fusion. At alpha 0.75 it scored 0.3854 there, below vector search alone.

The TypeScript client needs that `alpha` of 0.75 set explicitly, because it sends 0.5 otherwise. With ranked fusion at alpha 0.75 or more and the default of 100 results per side, keyword search only reorders what vector search found.

Then measure, because three datasets about science, nutrition and finance say little about yours. You need queries, and for each query the documents that answer it. Run every query with keyword search, with vector search and at each alpha with both fusion methods, then score the lists.

In the results, look at three things in this order:

1. The scores of keyword search alone and vector search alone, to see if one side is much weaker.
2. The gap between the best setting and the default, and the count of queries that scored higher and lower.
3. How far each search moves across fresh imports, over more than three of them, so you know which gaps are noise.

The [hybrid search page of the Weaviate docs](https://docs.weaviate.io/weaviate/search/hybrid?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=hybrid-search-alpha-fusion&utm_content=body-hybrid-howto) shows how to set alpha and the fusion method in each client.

## What this covered and what it didn't

We worked one merge out by hand and watched two queries move with alpha. Then I ran every alpha of the grid with both fusion methods on SciFact, NFCorpus and FiQA.

All three datasets are in English, and none of them holds an agent's memories. The largest has 57,638 documents, and one small embedding model produced every vector. The keyword side ran with its defaults and with one searchable property. Every search asked for 100 results, and a higher limit changes what each side brings to the merge. Every search of the sweep ran right after its import, and of the hybrid settings, only the default pair was repeated over many imports.

If you have a question, or a dataset where the default alpha loses clearly, post it in the [Weaviate forum](https://forum.weaviate.io).
