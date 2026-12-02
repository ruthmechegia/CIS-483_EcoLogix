<?php
header("Content-Type: application/json");
require_once "db.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    http_response_code(405);
    echo json_encode(["error" => "Use POST"]);
    exit;
}

$data = json_decode(file_get_contents("php://input"), true) ?? $_POST;

$tracking = strtoupper(trim($data["tracking"] ?? ""));
$preference = trim($data["preference"] ?? "");

// Only these locations are allowed
$allowed = ["Front Desk", "Campus Locker", "Department Office"];

if ($tracking === "" || !in_array($preference, $allowed, true)) {
    http_response_code(400);
    echo json_encode(["error" => "Choose a valid delivery location"]);
    exit;
}

// The preference can only change before the package is delivered
$stmt = $conn->prepare(
    "UPDATE packages SET delivery_preference = ?
    WHERE tracking = ? AND status <> 'Delivered'"
);

$stmt->bind_param("ss", $preference, $tracking);
$stmt->execute();

if ($stmt->affected_rows === 0) {
    $check = $conn->prepare("SELECT status, delivery_preference FROM packages WHERE tracking = ?");
    $check->bind_param("s", $tracking);
    $check->execute();
    $row = $check->get_result()->fetch_assoc();

    if (!$row) {
        http_response_code(404);
        echo json_encode(["error" => "Package not found"]);
        exit;
    }

    if ($row["status"] === "Delivered") {
        http_response_code(409);
        echo json_encode(["error" => "This package was already delivered"]);
        exit;
    }
    // Same value as before: nothing changed, still a success
}

echo json_encode(["success" => true, "preference" => $preference]);
