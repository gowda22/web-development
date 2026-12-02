console.log("start");

function orderFood(a) {
    setTimeout(() => {
        console.log("order placed");
        a();
    }, 2000);
}

function preparingFood(a) {
    setTimeout(() => {
        console.log("food is prepared");
        a();
    }, 5000);
}

function serveFood(a) {
    setTimeout(() => {
        console.log("Food is served");
        a();
    }, 1000);
}

function eatingFood() {
    setTimeout(() => {
        console.log("Had my meal");
    }, 3000);
}

orderFood(() => {
    preparingFood(() => {
        serveFood(() => {
            eatingFood();
        });
    });
});

console.log("end");