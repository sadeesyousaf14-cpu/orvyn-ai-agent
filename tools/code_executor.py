import ast


ALLOWED_NODES = (
    ast.Expression,
    ast.Constant,
    ast.BinOp,
    ast.UnaryOp,
    ast.Add,
    ast.Sub,
    ast.Mult,
    ast.Div,
    ast.Mod,
    ast.USub,
)


def execute_code(code: str):
    try:
        tree = ast.parse(code, mode="eval")

        for node in ast.walk(tree):
            if not isinstance(node, ALLOWED_NODES):
                return "Error: This code is not allowed."

        return str(evaluate(tree.body))

    except Exception as error:
        return f"Error: {error}"


def evaluate(node):
    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)):
            return node.value

        raise ValueError("Only numbers are allowed.")

    if isinstance(node, ast.UnaryOp):
        if isinstance(node.op, ast.USub):
            return -evaluate(node.operand)

        raise ValueError("Operation not allowed.")

    if isinstance(node, ast.BinOp):
        left = evaluate(node.left)
        right = evaluate(node.right)

        if isinstance(node.op, ast.Add):
            return left + right

        if isinstance(node.op, ast.Sub):
            return left - right

        if isinstance(node.op, ast.Mult):
            return left * right

        if isinstance(node.op, ast.Div):
            return left / right

        if isinstance(node.op, ast.Mod):
            return left % right

        raise ValueError("Operation not allowed.")

    raise ValueError("Expression not allowed.")
    