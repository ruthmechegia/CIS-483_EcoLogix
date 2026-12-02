const app = angular.module("campusEcoApp", []);

app.controller("TrackingController", function ($scope, $http) {
    $scope.trackingNumber = "";
    $scope.pkg = null;
    $scope.notifications = [];
    $scope.error = "";
    $scope.signName = "";
    $scope.signMessage = "";
    $scope.preference = "Front Desk";
    $scope.preferenceMessage = "";

    const MESSAGES = {
        "Checked In": "Your package arrived at the central hub.",
        "Ready for Delivery": "Your package is ready for delivery.",
        "Loaded": "Your package was loaded onto an electric cart.",
        "En Route": "Your package is on its way.",
        "Delivered": "Your package was delivered. Please sign for it.",
        "Signed by recipient": "You signed for this package. Thank you!"
    };

    // Retrieve package information
    $scope.trackPackage = function () {
        $scope.error = "";
        $scope.signMessage = "";
        $scope.pkg = null;
        $scope.notifications = [];

        return $http.get("../php/get_package.php", {
            params: {
                tracking: $scope.trackingNumber
            }
        })
        .then(function (response) {
            $scope.pkg = response.data;
            $scope.preference = response.data.delivery_preference;
            $scope.preferenceMessage = "";

            $scope.notifications = response.data.history
                .slice()
                .reverse()
                .map(function (event) {
                    return {
                        time: event.event_time,
                        text: MESSAGES[event.status] || event.status
                    };
                });

        }, function (response) {
            $scope.error =
                (response.data && response.data.error)
                || "Lookup failed.";
        });
    };

    // Electronic recipient signature
    $scope.confirmReceipt = function () {
        $http.post("../php/confirm_receipt.php", {
            tracking: $scope.pkg.tracking,
            signed_by: $scope.signName
        })
        .then(function () {
            $scope.signName = "";
            $scope.trackingNumber = $scope.pkg.tracking;

            $scope.trackPackage().then(function () {
                $scope.signMessage =
                    "Thank you! Your signature was saved.";
            });

        }, function (response) {
            $scope.signMessage =
                (response.data && response.data.error)
                || "Could not save your signature.";
        });
    };

    // Save the delivery location preference for this package
    $scope.savePreference = function () {
        $scope.preferenceMessage = "";

        $http.post("../php/save_preference.php", {
            tracking: $scope.pkg.tracking,
            preference: $scope.preference
        })
        .then(function () {
            $scope.pkg.delivery_preference = $scope.preference;
            $scope.preferenceMessage = "Saved! The courier will leave it at " + $scope.preference + ".";
        }, function (response) {
            $scope.preferenceMessage =
                (response.data && response.data.error)
                || "Could not save your preference.";
        });
    };
});
