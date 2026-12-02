class EcoCourier {
    constructor(name, vehicle, battery) {
        this.name = name;
        this.vehicle = vehicle;
        this.battery = battery;
        this.status = "Ready for Delivery";
    }

    updateStatus(newStatus) {
        this.status = newStatus;
    }
}

// Electric cart reported by the Node telemetry server
class Vehicle {
    constructor(id, name, battery, charging) {
        this.id = id;
        this.name = name;
        this.battery = battery;
        this.charging = charging;
    }

    update(data) {
        this.battery = data.battery;
        this.charging = data.charging;
    }

    isLow() {
        return this.battery < 20;
    }

    describe() {
        return this.battery + "%" + (this.charging ? " (charging)" : "");
    }
}

let cart = new Vehicle(3, "Cart 03", null, false);
const courier = new EcoCourier("Student Courier", cart, null);
const MILESTONES = ["Loaded", "En Route", "Delivered"];

// Where the cart marker sits on the route map for each status (percent)
const MAP_POSITIONS = {
    "Checked In": 0,
    "Ready for Delivery": 0,
    "Loaded": 33,
    "En Route": 66,
    "Delivered": 100
};

// Animates the cart marker along the route with jQuery
function moveCart(packageItem) {
    const position = MAP_POSITIONS[packageItem.status] || 0;

    $("#map-label").text(packageItem.tracking + " to " + packageItem.destination + ": " + packageItem.status);
    $("#map-destination").text(packageItem.destination);
    const $marker = $("#cart-marker");
    const trackWidth = $(".route-map").width() - $marker.outerWidth();

    $marker.stop().animate({ left: (trackWidth * position / 100) + "px" }, 1200);
}

// Delivery queue: every package that is not delivered yet, urgent first
function loadQueue(packageToShow) {
    $.getJSON(PHP_API + "get_packages.php?active=1")
        .done(function (packages) {
            const $queue = $("#queue").empty();

            if (packages.length === 0) {
                $queue.append("<p>No deliveries waiting.</p>");
                return;
            }

            packages.forEach(function (packageItem) {
                const $card = $('<div class="delivery"></div>');

                $("<h3></h3>")
                    .text(packageItem.tracking + " to " + packageItem.destination)
                    .appendTo($card);
                $("<p></p>")
                    .text("Priority: " + packageItem.priority + " | Status: " + packageItem.status + " | Leave at: " + packageItem.delivery_preference)
                    .appendTo($card);

                MILESTONES.forEach(function (milestone) {
                    $('<button type="button"></button>')
                        .text(milestone)
                        .attr("data-id", packageItem.id)
                        .attr("data-status", milestone)
                        .prop("disabled", milestone === packageItem.status)
                        .appendTo($card);
                });

                $queue.append($card);
            });

            fillPackageList(packages, packageToShow);

            // Show the first package on the map when the page opens
            if (!packageToShow) {
                moveCart(packages[0]);
            }
        })
        .fail(function () {
            showMessage("Could not load the delivery queue.", true);
        });
}

// Tracking number dropdown: pick which package the route map shows
let activePackages = [];

function fillPackageList(packages, packageToShow) {
    activePackages = packages;
    const $select = $("#map-package").empty();

    packages.forEach(function (p) {
        $("<option></option>")
            .val(p.tracking)
            .text(p.tracking + " - " + p.destination + " (" + p.status + ")")
            .appendTo($select);
    });

    // Keep the package that was just updated selected, if it is still active
    if (packageToShow && $select.find("option[value='" + packageToShow.tracking + "']").length) {
        $select.val(packageToShow.tracking);
    }
}

$("#map-package").on("change", function () {
    const tracking = $(this).val();
    const chosen = activePackages.find(function (p) { return p.tracking === tracking; });

    if (chosen) {
        moveCart(chosen);
    }
});

// One listener for every status button, including ones added later
$("#queue").on("click", "button", function () {
    const id = $(this).data("id");
    const status = $(this).data("status");
    const $card = $(this).closest(".delivery");
    const title = $card.find("h3").text().split(" to ");

    $.post(PHP_API + "update_status.php", { id: id, status: status })
        .done(function () {
            const updated = { tracking: title[0], destination: title[1], status: status };
            courier.updateStatus(status);
            showMessage("Delivery updated to " + status + ".");
            moveCart(updated);
            loadQueue(updated);
        })
        .fail(function (xhr) {
            showMessage(errorFrom(xhr, "Could not update the delivery."), true);
        });
});

// Live battery level from the Node.js telemetry server
function loadTelemetry() {
    $.getJSON(NODE_API + "telemetry")
        .done(function (data) {
            fillCartList(data.carts);
            const reading = data.carts.find(function (c) { return c.id === cart.id; });
            cart.update(reading);
            courier.battery = cart.battery;

            $("#cart-name").text(cart.name);
            $("#battery").text(cart.describe());
            $("#cart-marker").toggleClass("low-battery", cart.isLow());
            $("#dispatch-alert").text(data.alerts.length ? data.alerts[0].message : "");
        })
        .fail(function () {
            $("#battery").text("Telemetry offline (start the Node server)");
        });
}

// Cart picker: one option per cart, showing its live battery
function fillCartList(carts) {
    const $select = $("#cart-select");

    carts.forEach(function (c) {
        let $option = $select.find("option[value='" + c.id + "']");
        if (!$option.length) {
            $option = $("<option></option>").val(c.id).appendTo($select);
        }
        $option.text(c.name + " (" + c.battery + "%" + (c.charging ? ", charging" : "") + ")");
    });

    $select.val(String(cart.id));
}

// Courier switches to another cart
$("#cart-select").on("change", function () {
    const id = Number($(this).val());
    const name = $(this).find("option:selected").text().split(" (")[0];

    cart = new Vehicle(id, name, null, false);
    courier.vehicle = cart;
    $("#cart-marker").text(name);
    showMessage("Switched to " + name + ".");
    loadTelemetry();
});

// Courier reports the battery level shown on the cart
$("#battery-form").on("submit", function (event) {
    event.preventDefault();
    const level = Number($("#battery-input").val());

    $.ajax({
        url: NODE_API + "carts/" + cart.id + "/battery",
        method: "POST",
        contentType: "application/json",
        data: JSON.stringify({ battery: level })
    })
        .done(function () {
            showMessage("Battery level reported: " + level + "%.");
            loadTelemetry();
        })
        .fail(function (xhr) {
            showMessage(errorFrom(xhr, "Could not report the battery level."), true);
        });
});

$(function () {
    loadQueue();
    loadTelemetry();
    setInterval(loadTelemetry, 5000);
});