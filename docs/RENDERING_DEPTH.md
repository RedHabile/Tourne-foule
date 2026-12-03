# Schéma de rendu isométrique

La scène utilise une projection isométrique, pas une caméra 3D avec un vrai tampon de profondeur. L'ordre des appels Canvas détermine donc ce qui passe devant quoi.

## Repère du monde

- `x) augmente vers la droite du monde.
- `y) augmente vers l'avant de la place.
- `z) représente la hauteur réelle d'un objet.
- Projection écran : `screenX = cx + (x - y) × 0,866 × S`.
- Projection écran : `screenY = cy + (x + y) × 0,5 × S - z × S`.
- Pour deux objets posés au sol, la profondeur se compare avec `x + y` : la valeur la plus petite est au fond, la plus grande est au premier plan.

## Ordre global de dessin

```text
FOND
  1. Sol, quadrillage, trottoir et route
  2. Silhouette de la ville (immeubles lointains)
  3. Décor arrière de la place (arbres, café, terrasse, fanions)
  4. Bâtiment principal et son intérieur
  5. Porte arrière et éléments de façade
  6. Éclairage et mécanisme du portique
  7. Lames avant du portique
  8. Objets de premier plan + foule, triés par x + y
DEVANT
```

## Règles d'occlusion

1. Un objet dont l'ancrage au sol est derrière le bord arrière du magasin (`y < -W`) est dessiné avant le bâtiment. Les murs masquent alors naturellement sa partie cachée.
2. Les objets de la place situés devant le bâtiment sont dessinés après lui et triés avec les visiteurs par leur profondeur au sol (`x + y`).
3. La hauteur `z) déplace un point vers le haut de l'écran ; elle ne doit pas servir de profondeur au sol. Les arbres, lampadaires et personnages sont triés par leur pied/tronc au sol, pas par leur sommet.
4. Le décor lointain est dessiné avant le bâtiment dans le cache statique et dans le rendu de secours : les deux chemins doivent garder exactement le même ordre.
5. Pour ajouter un nouvel objet, fournir un ancrage au sol cohérent, puis le placer dans la couche arrière ou avant selon sa position réelle par rapport au bâtiment.

Cette organisation évite qu'un café, un arbre ou un élément de terrasse situé derrière le magasin soit peint par-dessus sa façade, et évite de confondre hauteur visuelle et profondeur au sol.
