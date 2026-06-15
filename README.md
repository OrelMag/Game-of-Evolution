# Game of Evolution

A browser-based educational population-genetics simulation. Each individual carries two homologous 120-locus genomes, produces recombining gametes, and contributes offspring according to relative reproductive fitness.

## Run

```sh
npm install
npm start
```

Open the URL printed by `serve`.

## Biological model

- Finite, constant-size populations with non-overlapping generations
- Diploid individuals with G, O, or D alleles at 120 loci
- Additive or simple allele-dominance phenotype expression
- Sexual reproduction without selfing, or asexual selfing
- Recombination during gamete formation
- Independent allele mutation and optional body-module translocation
- Fitness-weighted parent sampling
- Genetic drift emerging from finite parent and gamete sampling
- Trait-based environmental selection and ecological competition
- Live pause/resume/step playback with animated, changing habitats
- Metabolic, epistatic, sexual, artificial, and manual breeding pressures
- Optional age structure, carrying capacity, migration, assortative mating, and predator-prey co-evolution
- Complete parent IDs with a sampled pedigree display

G, O, and D are abstract alleles, not DNA bases. A legacy 120-character genome initializes a homozygous founder population, preserving existing creature inputs and `#g=` share links.

## Views

- **Population:** representative individuals from the selected generation
- **Ancestry:** interactive two-parent pedigree DAG with shared ancestors, depth controls, pan, and zoom
- **Population genetics:** allele-frequency, fitness, heterozygosity, fixation, and loss trends
- **Lineage path:** one recorded path through the real diploid pedigree
- **Individual inspector:** both homologous genomes and their expressed body-module phenotype

The application deliberately calls genetic-distance groupings clusters rather than species. Reproductive isolation is not modeled yet.

## Tests

```sh
npm test
```

The suite covers inheritance, dominance, recombination, mutation, deterministic replay, finite-population drift, directional selection, population lifecycle invariants, and a Playwright browser smoke test.

## Architecture

```text
src/
  genome/       haploid and diploid genomes, seeded randomness
  creature/     genotype-to-phenotype decoding and Canvas rendering
  simulation/   individuals, population lifecycle, snapshots, statistics
  selection/    phenotype- and ecology-based fitness functions
  ui/           retained legacy UI components
  main.js       population application coordinator
```
