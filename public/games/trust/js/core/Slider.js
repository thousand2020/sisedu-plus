/**************************************
{
	x:0, y:0, width:433,
	min:1, max:25, step:1,
	message: "rules/turns"
}
**************************************/
function Slider(config){

	var self = this;
	self.id = config.id;

	// Create DOM
	var dom = document.createElement("div");
	dom.className = "slider";
	dom.style.left = config.x+"px";
	dom.style.top = config.y+"px";
	dom.style.width = config.width+"px";
	self.dom = dom;

	// Background
	var bg = document.createElement("div");
	bg.className = "slider_bg";
	dom.appendChild(bg);

	// Knob
	var knob = document.createElement("div");
	knob.className = "slider_knob";
	dom.appendChild(knob);

	// Set value
	self.value = 0;
	var _paramToValue = function(param){
		var value = config.min + (config.max-config.min)*param;
		value = Math.round(value/config.step)*config.step;
		return value;
	};
	var _valueToParam = function(value){
		var param = (value-config.min)/(config.max-config.min); // to (0-1)
		return param;
	};
	self.setParam = function(param){

		// Bounds
		var value = config.min + (config.max-config.min)*param;
		value = Math.round(value/config.step)*config.step;
		self.value = value;

		// DOM
		knob.style.left = self.value*config.width-15;

	};
	self.setValue = function(value){

		// Set
		self.value = value;

		// DOM with param
		var param = _valueToParam(self.value);
		knob.style.left = param*(config.width-30);

	};
	if(config.message) listen(self, config.message, self.setValue);

    // Convert screen coordinates back to the original slide units.
    dom.style.touchAction = "none";
    let pointer;
    let offset;
    function localX(event) {
        const rect = dom.getBoundingClientRect();
        return (event.clientX - rect.left) * config.width / rect.width;
    }
    function update(event) {
        const param = (localX(event) - offset) / (config.width - 30);
        const value = _paramToValue(Math.max(0, Math.min(1, param)));
        if (self.value === value) return;
        if (config.message) publish(config.message, [value]);
        if (config.onchange) config.onchange(value);
    }
    dom.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        pointer = event.pointerId;
        dom.setPointerCapture(pointer);
        if (config.onselect) config.onselect();
        offset = knob.contains(event.target) ? localX(event) - knob.offsetLeft : 15;
        update(event);
    });
    dom.addEventListener("pointermove", (event) => {
        if (pointer === event.pointerId) update(event);
    });
    dom.addEventListener("lostpointercapture", () => { pointer = null; });

	// Add...
	self.add = function(){
		_add(self);
	};

	// Remove...
	self.remove = function(){
		unlisten(self);
		_remove(self);
	};

}
