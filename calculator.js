
const display = document.getElementById("display");
const preview = document.getElementById("preview");
const statusText = document.getElementById("displayStatus");
const keypad = document.getElementById("keypad");

let expression = "";
let lastAnswer = 0;
let angleMode = "DEG";
let justCalculated = false;

const HISTORY_KEY = "novacalc_history";
const THEME_KEY = "novacalc_theme";

function updateDisplay() {
  display.textContent = expression || "0";
  preview.textContent = " ";

  if (!expression) {
    statusText.textContent = "READY";
    return;
  }

  try {
    const result = calculate(expression);
    preview.textContent = "= " + formatResult(result);
    statusText.textContent = "LIVE PREVIEW";
  } catch {
    statusText.textContent = "INPUT";
  }
}

function formatResult(number) {
  if (!Number.isFinite(number)) throw Error("Invalid result");
  if (Math.abs(number) < 1e-12) number = 0;

  return Number(number.toPrecision(12)).toString();
}

function tokenize(input) {
  const tokens = [];
  const pattern = /\s*([0-9]*\.?[0-9]+(?:e[+-]?[0-9]+)?|[a-zA-Z]+|[()+\-*/^!%])/gy;
  let position = 0;

  while (position < input.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(input);
    if (!match) throw Error("Invalid input");
    tokens.push(match[1]);
    position = pattern.lastIndex;
  }

  return tokens;
}

function calculate(input) {
  const tokens = tokenize(
    input.replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-")
  );
  let index = 0;

  const peek = () => tokens[index];
  const take = () => tokens[index++];

  function expressionValue() {
    let value = term();

    while (peek() === "+" || peek() === "-") {
      const operator = take();
      const right = term();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  function startsValue(token) {
    return token !== undefined &&
      (token === "(" || /^[0-9.]/.test(token) ||
       /^[a-zA-Z]/.test(token));
  }

  function term() {
    let value = unary();

    while (true) {
      const token = peek();

      if (token === "*" || token === "/") {
        take();
        const right = unary();
        if (token === "/" && right === 0) throw Error("Division by zero");
        value = token === "*" ? value * right : value / right;
      } else if (startsValue(token)) {
        value *= unary();
      } else {
        break;
      }
    }
    return value;
  }

  function unary() {
    if (peek() === "+") {
      take();
      return unary();
    }
    if (peek() === "-") {
      take();
      return -unary();
    }
    return power();
  }

  function power() {
    let value = primary();
    if (peek() === "^") {
      take();
      value = Math.pow(value, unary());
    }
    return value;
  }

  function primary() {
    let value;
    const token = take();

    if (token === undefined) throw Error("Incomplete expression");

    if (token === "(") {
      value = expressionValue();
      if (take() !== ")") throw Error("Missing bracket");
    } else if (!isNaN(Number(token))) {
      value = Number(token);
    } else if (/^[a-zA-Z]+$/.test(token)) {
      const name = token.toLowerCase();

      if (["pi", "e", "ans"].includes(name)) {
        value = name === "pi" ? Math.PI :
          name === "e" ? Math.E : lastAnswer;
      } else {
        if (take() !== "(") throw Error("Function needs brackets");
        const argument = expressionValue();
        if (take() !== ")") throw Error("Missing bracket");

        const angle = angleMode === "DEG" ? Math.PI / 180 : 1;
        const functions = {
          sin: x => Math.sin(x * angle),
          cos: x => Math.cos(x * angle),
          tan: x => Math.tan(x * angle),
          sqrt: Math.sqrt,
          log: Math.log10,
          ln: Math.log,
          abs: Math.abs
        };

        if (!functions[name]) throw Error("Unknown function");
        value = functions[name](argument);
      }
    } else {
      throw Error("Invalid expression");
    }

    while (peek() === "%" || peek() === "!") {
      const operator = take();

      if (operator === "%") {
        value /= 100;
      } else {
        if (!Number.isInteger(value) || value < 0 || value > 170)
          throw Error("Factorial needs an integer from 0 to 170");

        let factorial = 1;
        for (let i = 2; i <= value; i++) factorial *= i;
        value = factorial;
      }
    }

    if (!Number.isFinite(value)) throw Error("Math error");
    return value;
  }

  const result = expressionValue();
  if (index !== tokens.length) throw Error("Invalid expression");
  return result;
}

function insertValue(value) {
  if (justCalculated && /[0-9.]|pi|e|Ans|sin|cos|tan|sqrt|log|ln|\(/i.test(value)) {
    expression = "";
  }

  justCalculated = false;

  if (value === "^2") expression += "^2";
  else expression += value;

  updateDisplay();
}

function clearAll() {
  expression = "";
  justCalculated = false;
  updateDisplay();
}

function backspace() {
  expression = expression.slice(0, -1);
  justCalculated = false;
  updateDisplay();
}

function changeSign() {
  if (!expression) {
    expression = "-";
  } else {
    expression = `-(${expression})`;
  }
  justCalculated = false;
  updateDisplay();
}

function showError(message) {
  statusText.textContent = "ERROR";
  preview.textContent = message;
}

function saveHistory(input, result) {
  const history = getHistory();
  history.unshift({
    expression: input,
    result: formatResult(result)
  });

  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
  renderHistory();
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function renderHistory() {
  const history = getHistory();
  const list = document.getElementById("historyList");

  document.getElementById("historyCount").textContent = history.length;

  if (!history.length) {
    list.innerHTML = `
      <div class="empty-history">
        <span>↗</span>
        <p>No calculations yet</p>
        <small>Your results will appear here.</small>
      </div>`;
    return;
  }

  list.innerHTML = history.map((item, index) => `
    <div class="history-item" data-history="${index}">
      <div class="history-expression"></div>
      <div class="history-result"></div>
    </div>
  `).join("");

  list.querySelectorAll(".history-item").forEach((element, index) => {
    element.querySelector(".history-expression").textContent = history[index].expression;
    element.querySelector(".history-result").textContent = "= " + history[index].result;

    element.addEventListener("click", () => {
      expression = history[index].expression;
      justCalculated = false;
      updateDisplay();
    });
  });
}

function calculateResult() {
  if (!expression) return;

  try {
    const original = expression;
    const result = calculate(original);
    lastAnswer = result;
    expression = formatResult(result);
    justCalculated = true;
    preview.textContent = " ";
    statusText.textContent = "CALCULATED";
    saveHistory(original, result);
  } catch (error) {
    showError(error.message === "Division by zero" ?
      "Cannot divide by zero" : "Check your expression");
  }

  display.textContent = expression;
}

keypad.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;

  const { value, action } = button.dataset;

  if (action === "clear") clearAll();
  else if (action === "backspace") backspace();
  else if (action === "equals") calculateResult();
  else if (action === "sign") changeSign();
  else if (value) insertValue(value);
});

document.getElementById("degButton").addEventListener("click", () => {
  angleMode = "DEG";
  setAngleMode();
});

document.getElementById("radButton").addEventListener("click", () => {
  angleMode = "RAD";
  setAngleMode();
});

function setAngleMode() {
  document.getElementById("degButton").classList.toggle("active", angleMode === "DEG");
  document.getElementById("radButton").classList.toggle("active", angleMode === "RAD");
  updateDisplay();
}

document.getElementById("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("light");
  const theme = document.body.classList.contains("light") ? "light" : "dark";
  localStorage.setItem(THEME_KEY, theme);
  updateThemeButton();
});

function updateThemeButton() {
  document.getElementById("themeToggle").textContent =
    document.body.classList.contains("light") ? "☾" : "☼";
}

if (localStorage.getItem(THEME_KEY) === "light") {
  document.body.classList.add("light");
}
updateThemeButton();

document.getElementById("clearHistory").addEventListener("click", () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

document.addEventListener("keydown", event => {
  if (event.ctrlKey || event.altKey || event.metaKey) return;

  if (/^[0-9.]$/.test(event.key)) insertValue(event.key);
  else if (event.key === "+") insertValue("+");
  else if (event.key === "-") insertValue("−");
  else if (event.key === "*") insertValue("×");
  else if (event.key === "/") {
    event.preventDefault();
    insertValue("÷");
  }
  else if (event.key === "^") insertValue("^");
  else if (event.key === "%") insertValue("%");
  else if (event.key === "(" || event.key === ")") insertValue(event.key);
  else if (event.key === "Enter" || event.key === "=") {
    event.preventDefault();
    calculateResult();
  }
  else if (event.key === "Backspace") backspace();
  else if (event.key === "Escape") clearAll();
});

renderHistory();
updateDisplay();
