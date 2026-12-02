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
$signedBy = trim($data["signed_by"] ?? "");

if ($tracking === "" || $signedBy === "" || strlen($signedBy) > 100) {
    http_response_code(400);
    echo json_encode(["error" => "Type your full name to sign for the package"]);
    exit;
}

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

try {
    $conn->begin_transaction();

    $stmt = $conn->prepare(
        "SELECT id, status, signed_at FROM packages
        WHERE tracking = ? FOR UPDATE"
    );

    $stmt->bind_param("s", $tracking);
    $stmt->execute();
    $package = $stmt->get_result()->fetch_assoc();

    if (!$package) {
        $conn->rollback();
        http_response_code(404);
        echo json_encode(["error" => "Package not found"]);
        exit;
    }

    if ($package["status"] !== "Delivered") {
        $conn->rollback();
        http_response_code(409);
        echo json_encode(["error" => "You can sign only after the package is delivered"]);
        exit;
    }

    if ($package["signed_at"] !== null) {
        $conn->rollback();
        http_response_code(409);
        echo json_encode(["error" => "This package has already been signed for"]);
        exit;
    }

    $update = $conn->prepare(
        "UPDATE packages SET signed_by = ?, signed_at = NOW()
        WHERE id = ?"
    );

    $update->bind_param("si", $signedBy, $package["id"]);
    $update->execute();

    $status = "Signed by recipient";

    $event = $conn->prepare(
        "INSERT INTO transit_events (package_id, status)
        VALUES (?, ?)"
    );

    $event->bind_param("is", $package["id"], $status);
    $event->execute();

    $conn->commit();

    echo json_encode(["success" => true]);

} catch (mysqli_sql_exception $e) {
    $conn->rollback();
    http_response_code(500);
    echo json_encode(["error" => "Could not save your signature"]);
}