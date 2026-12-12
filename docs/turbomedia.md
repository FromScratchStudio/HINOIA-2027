# Collections et turbomédia

Chaque collection HINOIA est décrite par **son propre catalogue**, et le format par défaut de ses one-shots,
chapitres et épisodes est le **turbomédia** exporté par TurboMédia Studio. Les chapitres et épisodes ne sont pas
listés à la main : ce sont les **séquences** du turbomédia.

> Exemple complet dans le dépôt : `public/catalogs/assets/projects/exemple-turbomedia/` (l'export de démonstration
> de HINOIA-CATALOG, publié en `series`), visible sur `/collections/assets/exemple-turbomedia/`. Voir la section
> « Example » du [README](../README.md).

## Arborescence

```
data/site.json                         "collections": ["norush", "las-casas", …]   ← ordre de la grille
public/catalogs/<collection>/
  collection-catalog.json              ← la collection et ses projets (à éditer)
  collection-catalog.js                ← jumeau généré : window.__HINOIA_DATA__ = { … }
  projects/<projet>/                   ← l'export du studio, tel quel
    sequence.json · sequence.js · assets/…
public/vendor/turbomedia-player.js     ← lecteur partagé par tous les projets
```

Un dossier de collection a la même forme que [HINOIA-CATALOG](https://github.com/FromScratchStudio/HINOIA-CATALOG)
(`catalogue.json` + `projects/<id>/`) : ses champs sont un sur-ensemble de ceux de `catalogue.json`.

## Publier un projet

1. Dans TurboMédia Studio : **Exporter** → dossier `export/` (`sequence.json`, `sequence.js`, `assets/`).
2. Dans ce dépôt :

```bash
npm run catalog:add -- <dossier-export> --collection norush --id itinerance --format series \
    --title "Itinérance" --description "Une ligne." --overview "Le résumé long." --tags "BD, SF"
```

| Option | |
|---|---|
| `--collection` | **Requis.** Collection cible ; créée si besoin (`--collection-title`, `--collection-description`) et ajoutée à `data/site.json`. |
| `--id` | Dossier et URL du projet ; sinon tiré du titre. |
| `--format` | `oneshot` · `series` (chapitres) · `video` (épisodes) · `wall` · `mixed`. Défaut : one-shot pour une séquence, série au-delà. |
| `--sequence-label` | Nom de l'unité de lecture (« Partie », « Épisode »…), sinon déduit du format. |
| `--cover` | Couverture imposée ; sinon celle choisie dans le studio, sinon la première image. |
| `--update-player` | Remplace `public/vendor/turbomedia-player.js` par le lecteur de l'export (à faire quand le studio évolue). |

**Republier** le même `--id` remplace les fichiers du projet (pas d'asset orphelin) et **conserve** tout ce qui a
été saisi à la main dans le catalogue (textes, vignette, contenus complémentaires, bande-son, surcharges de
séquences). Ajouter un chapitre = ajouter une séquence dans le studio, puis republier.

On peut aussi copier l'export à la main dans `projects/<id>/` et écrire l'entrée soi-même ; `npm run catalog:pack`
(lancé aussi avant chaque build) régénère les jumeaux `.js` manquants ou périmés.

## `collection-catalog.json`

```json
{
  "id": "col-1",
  "title": "NORUSH",
  "description": "Collection narrative…",
  "thumbnail": "/assets/collections/norush/thumbnail.jpg",
  "projects": [
    {
      "id": "itinerance",
      "title": "Itinérance",
      "description": "Une ligne sous le titre.",
      "overview": "Le résumé long de la page projet.",
      "tags": ["BD", "SF"],
      "format": "series",
      "cover": "projects/itinerance/assets/cover.jpg",
      "path": "projects/itinerance/sequence.json",
      "player": { "mode": "step" },
      "sequences": {
        "seq-intro": { "title": "Prologue", "slug": "prologue", "description": "Avant le départ." },
        "4": { "hidden": true }
      },
      "entries": [
        { "id": "e-1", "slug": "scenario", "kind": "html", "source": "inline", "title": "Scénario", "html": "<p>…</p>" }
      ],
      "soundtrack": []
    }
  ]
}
```

| Champ (projet) | |
|---|---|
| `id` (ou `slug`), `title` | **Requis.** `slug` (défaut : `id`) fait l'URL `/collections/<collection>/<slug>/`. Une entrée incomplète est ignorée avec un avertissement au build, sans casser le site. |
| `path` | `sequence.json` de l'export TurboMédia (relatif au catalogue, ou URL). |
| `format` | Présentation : `oneshot` (le lecteur directement sur la page du projet), `series` (liste de **chapitres**), `video` (liste d'**épisodes**), `wall`, `mixed`. |
| `sequences` | Surcharges par séquence, clé = `id` de la séquence ou son numéro (`"1"`, `"2"`…) : `title`, `slug`, `description`, `thumbnail`, `hidden`. |
| `player` | Réglages du lecteur : `mode` (`step` · `continuous`), `loop`, `controls`, `startOverlay`, `keyboard`, `clickToAdvance`, `preload`, `splashMinMs`, `deformBackend`, `annotations`, `recording`, `recordMicrophone`. |
| `cover` / `thumbnail` | Vignette du projet (`thumbnail` l'emporte) ; sinon la couverture définie dans le studio. |
| `entries` | Contenus complémentaires (« Autour du projet ») : mêmes formes qu'avant (`html`, `text`, `image`, `audio`, `pdf`, `chapter`, `link`, `video`) plus `turbomedia`. |
| `soundtrack` | Bande-son du projet (lecteur flottant). |

Les chemins relatifs sont résolus depuis le dossier du catalogue ; ceux d'un `sequence.json`, depuis le sien. Les
chemins commençant par `/` partent de `public/`.

### Chapitres, épisodes, one-shot

- **Série / vidéo** : chaque séquence publiée devient une feuille, dans l'ordre du projet —
  `/collections/norush/itinerance/<slug-de-la-sequence>/`. Le lecteur n'y lit que cette séquence ; « Suivant »
  mène au chapitre suivant. Slug = titre de la séquence (`slugify`), sauf surcharge `sequences.<id>.slug` : pour
  garder une URL stable, fixez le slug avant de renommer une séquence publiée.
- **One-shot** : une seule feuille `lecture`, qui lit tout le projet, avec le sommaire de ses séquences ; elle est
  aussi affichée directement sur la page du projet.
- Une couverture de séquence définie dans le studio (`sequenceCoversEnabled`) sert de vignette au chapitre.

### Feuille `turbomedia` écrite à la main

Pour un bonus, un teaser… dans un projet de n'importe quel format :

```json
{ "id": "t-1", "slug": "teaser", "kind": "turbomedia", "title": "Teaser", "src": "projects/teaser/sequence.json" }
```

`"sequence": 2` (index 0-based) limite la lecture à une séquence.

## Lecteur

`public/vendor/turbomedia-player.js` est le script autonome de TurboMédia Studio (`packages/player`, build
`npm run build:player`), chargé à la première feuille turbomédia ouverte. Il suit le thème du site (évènement
`hinoia-theme`), se met en pause quand sa couche passe sous une autre, et se libère quand on la quitte.

## Jumeaux `.js`

Le site lit les `.json` (au build, puis en HTTP). Chaque `.json` a aussi un jumeau `.js`
(`window.__HINOIA_DATA__ = …`, même contrat que le studio et HINOIA-CATALOG) pour qu'un dossier de collection
reste lisible en `file://`. Ils sont générés, ne les éditez pas.
