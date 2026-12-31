#set document(title: "Lorem Ipsum in Typst")
#set page(paper: "a4", margin: (x: 3cm, y: 2.5cm), numbering: "1")
#set text(size: 11pt)
#set par(justify: true)
#set heading(numbering: "1.")
#set math.equation(numbering: "(1)")

#align(center)[
  #text(size: 18pt, weight: "bold")[Lorem Ipsum in Typst]

  Lorem I. Dolor, Tempor Magna
]

= Introduction

Lorem ipsum dolor sit amet, *consectetur adipiscing* elit, sed do eiusmod tempor incididunt ut labore et _dolore magna_ aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat @ipsum2024. This note makes three points:

- quis autem vel eum iure reprehenderit, qui in ea voluptate velit esse;
- vel illum qui dolorem eum fugiat, at the rate in @rate;
- at vero eos et accusamus et iusto odio, on the tasks of @scores.

= Method

Given pairs $(x_i, y_i)$ and a domain $Omega$, the parameters $theta$ reduce the loss

$ L(theta) = 1/N sum_(i=1)^N norm(y_i - f_theta (x_i))^2 + lambda integral_Omega abs(nabla f_theta)^2 dif x, $ <loss>

$ f_theta (x) = sigma(mat(w_11, dots.c, w_(1 n); dots.v, dots.down, dots.v; w_(m 1), dots.c, w_(m n)) vec(x_1, dots.v, x_n) + b), $ <layer>

where $lambda > 0$ and $sigma(z) = max(z, 0)$. @domain shows $Omega$ after one layer of @layer.

#figure(
  image("figures/waves.png", width: 80%),
  caption: [The domain $Omega$ after one layer.],
) <domain>

= Analysis

Let $nabla L$ be Lipschitz with constant $beta$ and let $eta <= 1 / beta$. Then after $T$ steps

$ min_(0 <= t < T) norm(nabla L(theta_t))^2 <= (2 (L(theta_0) - L^star)) / (eta T). $ <rate>

Itaque earum rerum hic tenetur a sapiente delectus, ut aut reiciendis voluptatibus maiores alias consequatur aut perferendis doloribus asperiores repellat @veniam2023.

= Experiments

Temporibus autem quibusdam et aut officiis debitis aut rerum necessitatibus saepe eveniet. @scores lists the results.

#figure(
  table(
    columns: 5,
    align: (left, left, center, center, center),
    stroke: none,
    table.hline(),
    [*Model*], [*Size*], [*Lorem*], [*Ipsum*], [*Dolor*],
    table.hline(stroke: 0.5pt),
    [Tempor], [S], [71.4], [64.9], [58.2],
    [], [M], [74.8], [68.3], [61.7],
    [], [L], [76.9], [70.1], [63.0],
    table.hline(stroke: 0.5pt),
    [Ours], [S], [73.6], [67.2], [60.9],
    [], [M], [77.0], [70.8], [64.1],
    [], [L], [*78.7*], [*72.6*], [*65.4*],
    table.hline(),
  ),
  caption: [Scores on the three tasks, in percent.],
) <scores>

The update takes a few lines of Python:

```python
def step(f, grad, x, r):
    g = grad(x)
    drop = g @ g / 2
    while f(x - r * g) > f(x) - r * drop:
        r /= 2
    return x - r * g
```

= Conclusion

Nam libero tempore, cum soluta nobis est eligendi optio cumque nihil impedit quo minus id quod maxime placeat facere possimus, omnis voluptas assumenda est, omnis dolor repellendus.

#bibliography("demo.bib", style: "ieee")
