# Syntaxe supportée par la synchronisation code → design

Le code est **toujours** converti en modèle de document (AST Babel → représentation
intermédiaire → nœuds) ; il n'est jamais exécuté. Trois issues sont possibles quand vous
modifiez le code d'une page :

| Issue | Condition | Effet |
| --- | --- | --- |
| **Appliqué** | Le code respecte la syntaxe ci-dessous | Le design est mis à jour ; les ids des éléments sont conservés autant que possible (rapprochement par position, type et texte) |
| **Erreur de syntaxe** | Le code ne se parse pas | Erreur localisée (ligne:colonne) dans l'éditeur ; **le design n'est pas modifié** |
| **Préservé** | Code valide mais hors périmètre | Le code est conservé tel quel (`page.codeOverride`), utilisé à l'export, et le canvas est verrouillé avec un bandeau. « Discard code & resume » revient au code généré |

## Forme du fichier

```tsx
import { ArrowRight, Star } from "lucide-react"; // optionnel, uniquement lucide-react

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white">
      {/* Hero */}
      <section className="px-6 py-24 max-md:py-12">
        <h1 className="text-5xl font-bold text-primary">Titre</h1>
      </section>
    </main>
  );
}
```

- Un seul `export default function` (nom libre) dont le corps est un unique `return (<main>…</main>)`.
- Imports autorisés : uniquement des icônes nommées de `lucide-react` parmi celles de la bibliothèque.
- Un commentaire JSX `{/* Nom */}` juste avant un élément devient le **nom du calque**.

## Éléments

| JSX | Type de nœud | Attributs acceptés |
| --- | --- | --- |
| `div section header footer nav main article aside ul ol li figure` (avec enfants) | container | — |
| `h1`…`h6` | heading (texte) | — |
| `p span blockquote small strong em figcaption`, `div`/`li` contenant uniquement du texte | text | — |
| `button` | button (texte ou enfants) | `type` |
| `a` | link (texte ou enfants) | `href`, `target` |
| `img` | image | `src`, `alt`, `loading` |
| `video` | video | `src`, `poster`, `controls`, `autoPlay`, `muted`, `loop`, `playsInline` |
| `<Star />` (icône lucide importée) | icon | — |
| `hr` | divider | — |
| `form` | form | `action` |
| `input` / `textarea` / `label` | input / textarea / label | `type name placeholder required` / `name placeholder rows` / `htmlFor` |

Sur tous les éléments : `className` (chaîne littérale), `id`, `title`, `role`, `aria-label`, `hidden` (masqué au chargement)
et les interactions au clic `data-sf-action` (`toggle`, `show`, `hide`, `tab`) + `data-sf-target` (id HTML de la cible).
Les attributs générés automatiquement (`rel` sur `target="_blank"`, `type="button"`, `alt=""`, `aria-hidden`) sont acceptés.

Les éléments de texte (`h1`, `p`, `span`…) contiennent **uniquement du texte** : du texte riche
(`<p>Bonjour <strong>monde</strong></p>`) est hors périmètre. En revanche, un conteneur qui mélange
texte et éléments (`<div>Bonjour <strong>monde</strong></div>`) est normalisé : les fragments de
texte deviennent des `<span>`.

## Classes Tailwind

- Classes **reconnues** (éditables dans le panneau) : layout, flex/grid, position, dimensions,
  espacements, typographie, couleurs (palette Tailwind, tokens du projet, valeurs arbitraires
  `[#hex]`), dégradés, bordures, rayons, ombres, opacité, transitions, transformations, et leurs
  variantes `hover:` et `max-lg:` / `max-md:` / `max-[Npx]:` (breakpoints du projet).
- Animations : `animate-[sf-<nom>_<durée>ms_<courbe>_<délai>ms[_<répétitions>|_infinite][_<sens>]_both]`
  avec `motion-reduce:animate-none` ; apparition au scroll : `[animation-timeline:view()]
  [animation-range:entry_0%_cover_30%]` ; suivi du scroll : `[animation-range:cover_0%_cover_100%]` ;
  survol : `motion-safe:hover:animate-[…]`. Les courbes non standard s'écrivent `cubic-bezier(…)`
  (ex. `cubic-bezier(0.34,1.56,0.64,1)` = rebond léger).
- Toute autre classe valide (y compris mobile-first `sm:`/`md:`/`lg:`, `focus:`, `dark:`…) est
  **conservée** dans les « classes libres » de l'élément, avec un avertissement : elle s'applique
  dans l'aperçu et l'export mais n'est pas éditable visuellement.

## Hors périmètre (code préservé)

- Expressions JSX : `{variable}`, `.map()`, conditions, template strings, `className={…}`
- Gestionnaires d'événements (`onClick`…), objets `style`, spreads `{...props}`, `dangerouslySetInnerHTML`, fragments `<>…</>`
- Tout attribut absent du tableau ci-dessus (`ref`, `key`, `data-*`…)
- Composants personnalisés ou imports autres que `lucide-react`
- Hooks, état, plusieurs composants, logique avant le `return`
- URLs non sûres : seuls `http(s)://`, `mailto:`, `tel:`, `#…` et les chemins relatifs sont acceptés (`javascript:`, `data:`… sont refusés)
